/** Auditoria somente de leitura: não corrige, não publica e não testa URLs externas. */
export function revisarConteudo(dados, hoje = new Date()) {
  const avisos = [];
  const adicionar = (secao, registro, campo, mensagem, nivel = 'revisar') => avisos.push({secao, id:registro.id, titulo:registro.titulo || registro.evento || registro.nome || 'Sem título', campo, mensagem, nivel});
  const diaHoje = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Recife',year:'numeric',month:'2-digit',day:'2-digit'}).format(hoje);
  const enderecos = new Map([
    ['diario',new Set((dados.posts || []).map(r=>r.slug))],
    ['galeria',new Set((dados.albuns || []).map(r=>r.slug))],
    ['trofeus',new Set((dados.trofeus || []).map(r=>r.slug))],
  ]);
  const configs = [
    ['diario','posts',['titulo','data','local','resumo','corpo'],'capa_url','capa_alt'],
    ['galeria','albuns',['titulo','data','descricao'],'capa_url','capa_alt'],
    ['trofeus','trofeus',['evento','historia'],'foto_url','foto_alt'],
    ['encontros','encontros',['nome','inicio','cidade','uf'],null,null],
  ];
  for (const [secao,tabela,obrigatorios,foto,alt] of configs) {
    const slugs = new Set();
    for (const r of dados[tabela] || []) {
      for (const campo of obrigatorios) if (!String(r[campo] ?? '').trim()) adicionar(secao,r,campo,`Informação ausente: ${campo}.`);
      if (foto && !r[foto] && !(r.trofeu_fotos || []).length) adicionar(secao,r,foto,'Sem foto principal.');
      if (foto && r[foto] && !String(r[alt] || '').trim()) adicionar(secao,r,alt,'Foto principal sem descrição acessível.');
      for (const f of [...(r.album_fotos || []),...(r.trofeu_fotos || [])]) if (!String(f.legenda || '').trim()) adicionar(secao,r,'fotos','Há foto adicional sem legenda/descrição.');
      if (tabela !== 'encontros') {
        if (!r.slug) adicionar(secao,r,'slug','Endereço (slug) ausente.');
        else if (slugs.has(r.slug)) adicionar(secao,r,'slug','Endereço repetido nesta seção.');
        slugs.add(r.slug);
      }
      for (const campo of ['capa_url','foto_url','video_youtube','video_arquivo','fonte_url']) {
        const valor = r[campo];
        if (!valor) continue;
        const v=String(valor).trim();
        const interno = campo !== 'fonte_url' && campo !== 'video_youtube' && /^\/(?!\/)/.test(v) && !/[\\\s\u0000-\u001f]/.test(v);
        let web=false;
        try {const u=new URL(v);web=['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&!/[\u0000-\u0020\\]/.test(v);} catch {}
        if (!interno && !web) adicionar(secao,r,campo,`Endereço inválido ou protocolo não permitido: ${campo}.`,'atencao');
      }
      // Referências internas em Markdown: confere os slugs sem fazer requisições.
      for (const referencia of String(r.corpo || '').matchAll(/\]\(\/(diario|galeria|trofeus)\/([^\s)]+)\)/g)) {
        const slug = referencia[2].split(/[?#]/)[0].replace(/\/$/,'');
        if(!enderecos.get(referencia[1]).has(slug))adicionar(secao,r,'corpo',`Link interno sem registro correspondente: /${referencia[1]}/${slug}.`,'atencao');
      }
      for (const campo of ['data','inicio','fim','conferido_em']) {
        if (r[campo] && (!/^\d{4}-\d{2}-\d{2}$/.test(r[campo]) || !Number.isFinite(Date.parse(r[campo])) || new Date(r[campo]).toISOString().slice(0,10)!==r[campo])) adicionar(secao,r,campo,`Data inválida: ${campo}.`,'atencao');
      }
      if (tabela === 'encontros') {
        if (r.fim && r.inicio && r.fim < r.inicio) adicionar(secao,r,'fim','Término anterior ao início.','atencao');
        if (!r.cancelado && (r.fim || r.inicio) < diaHoje) adicionar(secao,r,'inicio','Evento encerrado: confira se o registro histórico está correto.','informacao');
        if (!r.cancelado && (r.fim || r.inicio) >= diaHoje) {
          if (!r.fonte_url) adicionar(secao,r,'fonte_url','Encontro futuro sem fonte oficial.');
          const conferencia = Date.parse(r.conferido_em);
          if (!Number.isFinite(conferencia) || hoje.valueOf()-conferencia > 90*86400000) adicionar(secao,r,'conferido_em','Fonte não conferida nos últimos 90 dias.');
        }
      }
    }
  }
  return avisos;
}

export async function abrirRevisaoEditorial({area, supabase, vigente, editar}) {
  const doc=area.ownerDocument;
  area.replaceChildren();
  const titulo=doc.createElement('h2');titulo.textContent='Revisão editorial';area.append(titulo);
  const explicacao=doc.createElement('p');explicacao.textContent='Somente leitura. Confere campos, datas, descrições e formato dos links. Não verifica se um endereço externo está no ar. Nenhuma correção ou publicação é automática.';area.append(explicacao);
  const status=doc.createElement('p');status.setAttribute('role','status');status.textContent='Conferindo o acervo…';area.append(status);
  try {
    const consultas=[['posts','*'],['albuns','*,album_fotos(*)'],['trofeus','*,trofeu_fotos(*)'],['encontros','*']];
    const dados={};
    // Paginação explícita: Supabase costuma limitar a resposta a 1000 linhas.
    for (const [tabela,selecao] of consultas) {
      dados[tabela]=[];
      for(let pagina=0;;pagina++) {
        if(!vigente() || !status.isConnected)return;
        const {data,error}=await supabase.from(tabela).select(selecao).order('id').range(pagina*500,pagina*500+499);
        if(!vigente() || !status.isConnected)return;
        if(error)throw error;
        dados[tabela].push(...(data || []));
        if(!data || data.length<500)break;
      }
    }
    const avisos=revisarConteudo(dados);
    status.textContent=`${avisos.length} apontamentos. ${Object.values(dados).reduce((n,lista)=>n+lista.length,0)} registros conferidos, incluindo rascunhos.`;
    const label=doc.createElement('label');label.textContent='Filtrar por seção ';const filtro=doc.createElement('select');label.append(filtro);
    for(const [valor,nome] of [['','Todas'],['diario','Diário'],['galeria','Galeria'],['trofeus','Troféus'],['encontros','Encontros']]) {const op=doc.createElement('option');op.value=valor;op.textContent=nome;filtro.append(op);}
    const lista=doc.createElement('ul');area.append(label,lista);
    const desenhar=()=>{
      lista.replaceChildren();
      const visiveis=avisos.filter(a=>!filtro.value||a.secao===filtro.value);
      if(!visiveis.length){const li=doc.createElement('li');li.textContent='Nenhum apontamento nesta seleção.';lista.append(li);}
      for(const a of visiveis){
        const li=doc.createElement('li');li.className='pn-revisao-item';
        const texto=doc.createElement('p');texto.textContent=`${a.titulo} · ${a.nivel}: ${a.mensagem}`;
        const botao=doc.createElement('button');botao.type='button';botao.className='pn-btn';botao.textContent='Abrir no editor';
        botao.addEventListener('click',()=>{if(!vigente())return;const tabela=consultas[['diario','galeria','trofeus','encontros'].indexOf(a.secao)][0];editar(a.secao,dados[tabela].find(r=>r.id===a.id));});
        li.append(texto,botao);lista.append(li);
      }
    };
    filtro.addEventListener('change',desenhar);desenhar();
  } catch {if(vigente() && status.isConnected)status.textContent='Não foi possível concluir a revisão. Nenhum dado foi alterado. Abra a revisão novamente para tentar de novo.';}
}
