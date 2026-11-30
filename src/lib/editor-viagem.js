/** Seleção editorial explícita, sem associações por semelhança de nome/cidade. */
export function montarEditorViagem(raiz, {client, registro = {}, vigente = () => true, tipo}) {
  const doc=raiz.ownerDocument;
  const originais={viagem_ativa:registro.viagem_ativa===true,viagem_albuns:[...(registro.viagem_albuns || [])],viagem_trofeus:[...(registro.viagem_trofeus || [])]};
  const selecionados={albuns:new Set(originais.viagem_albuns),trofeus:new Set(originais.viagem_trofeus)};
  const criar=(tag,texto)=>{const el=doc.createElement(tag);if(texto)el.textContent=texto;return el;};
  raiz.replaceChildren(criar('h3','Página desta viagem'));
  const label=criar('label');const ativar=criar('input');ativar.type='checkbox';ativar.checked=originais.viagem_ativa;ativar.name='viagem_ativa';label.append(ativar,doc.createTextNode(' Criar página desta viagem'));raiz.append(label);
  raiz.append(criar('p','Use para reunir registros de um passeio: o relato fica no Diário; Viagens reúne os álbuns, as lembranças e as informações do percurso. Marque somente itens que pertencem a esta viagem — Moto Rock e Moto Fest podem ser visitas diferentes.'));
  const restricao=criar('p');restricao.setAttribute('role','status');raiz.append(restricao);
  const conteudo=criar('div');raiz.append(conteudo);
  const status=criar('p','Carregando álbuns e lembranças…');status.setAttribute('role','status');conteudo.append(status);
  let carregado=false, erro=false, geracao=0;
  const elegivel=()=>['relato','crônica'].includes(tipo?.value ?? registro.tipo ?? 'relato');
  const atualizar=()=>{ativar.disabled=!elegivel();conteudo.hidden=!ativar.checked||!elegivel();restricao.textContent=elegivel()?'Só aparecerá com o relato publicado e a data liberada. Itens em rascunho ficam ocultos ao visitante.':'Disponível apenas para Relato de viagem e Crônica. Os vínculos são preservados se você mudar o tipo.';};
  ativar.addEventListener('change',atualizar);tipo?.addEventListener('change',atualizar);atualizar();
  raiz.lerViagem=()=>{
    const ativa=ativar.checked&&elegivel();
    if(ativa&&!carregado)throw new Error(erro?'Não foi possível conferir os vínculos. Use “Tentar novamente” antes de salvar.':'Aguarde carregar os álbuns e lembranças antes de salvar.');
    return {viagem_ativa:ativa,viagem_albuns:[...selecionados.albuns],viagem_trofeus:[...selecionados.trofeus]};
  };
  const imagemSegura=valor=>{
    if(typeof valor!=='string'||/[\\\u0000-\u0020]/.test(valor))return null;
    if(valor.startsWith('/')&&!valor.startsWith('//'))return valor;
    try{const u=new URL(valor);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch{return null;}
  };
  const carregar=async()=>{
    const rodada=++geracao;erro=false;status.textContent='Carregando álbuns e lembranças…';
    try {
      const listas={};
      for(const [tabela,colunas] of [['albuns','id,titulo,data,local,publicado,capa_url,capa_mini'],['trofeus','id,evento,ano,data,cidade,tipo,publicado,foto_url,foto_mini']]){
        listas[tabela]=[];
        for(let pagina=0;;pagina++){
          if(!vigente()||!raiz.isConnected||rodada!==geracao)return;
          const {data,error}=await client.from(tabela).select(colunas).order('id').range(pagina*500,pagina*500+499);
          if(!vigente()||!raiz.isConnected||rodada!==geracao)return;
          if(error)throw error;listas[tabela].push(...(data || []));if(!data||data.length<500)break;
        }
      }
      conteudo.replaceChildren(status);carregado=true;
      status.textContent='Selecione os registros pelo título, foto e data. Nada é vinculado automaticamente.';
      for(const tabela of ['albuns','trofeus']){
        const grupo=criar('fieldset');grupo.append(criar('legend',tabela==='albuns'?'Álbuns desta viagem':'Troféus e lembranças desta viagem'));
        const buscaLabel=criar('label','Buscar por título, cidade ou ano ');const busca=criar('input');busca.type='search';buscaLabel.append(busca);grupo.append(buscaLabel);
        const lista=criar('div');lista.className='pn-vinculos-lista';grupo.append(lista);
        const itens=[...listas[tabela]].sort((a,b)=>(a.titulo||a.evento).localeCompare(b.titulo||b.evento,'pt-BR'));
        // Referências removidas/inacessíveis nunca desaparecem silenciosamente ao salvar.
        for(const id of selecionados[tabela])if(!itens.some(r=>r.id===id))itens.push({id,titulo:'Item indisponível ou removido',indisponivel:true});
        const cards=[];
        for(const item of itens){
          const card=criar('label');card.className='pn-vinculo';
          const check=criar('input');check.type='checkbox';check.checked=selecionados[tabela].has(item.id);check.value=item.id;check.dataset.tabela=tabela;
          check.addEventListener('change',()=>{if(check.checked)selecionados[tabela].add(item.id);else selecionados[tabela].delete(item.id);});card.append(check);
          const src=imagemSegura(item.capa_mini||item.capa_url||item.foto_mini||item.foto_url);
          if(src){const img=criar('img');img.src=src;img.alt='';img.loading='lazy';img.width=76;img.height=76;card.append(img);}
          const texto=criar('span');texto.append(criar('strong',item.titulo||item.evento));
          const meta=[item.local||item.cidade,item.data||item.ano,item.tipo,item.indisponivel?'Retire a seleção se não pertencer mais ao acervo':item.publicado?'Publicado':'Rascunho — não aparece ao visitante'].filter(Boolean).join(' · ');
          texto.append(criar('small',meta));card.append(texto);lista.append(card);cards.push(card);
        }
        const vazia=criar('p');vazia.setAttribute('role','status');grupo.append(vazia);
        const limpar=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
        const filtrar=()=>{let n=0;for(const card of cards){card.hidden=!limpar(card.textContent).includes(limpar(busca.value));if(!card.hidden)n++;}vazia.textContent=n?`${n} itens encontrados.`:'Nenhum item encontrado.';};
        busca.addEventListener('input',filtrar);filtrar();conteudo.append(grupo);
      }
    }catch{
      if(!vigente()||!raiz.isConnected||rodada!==geracao)return;
      erro=true;status.textContent='Não foi possível carregar os vínculos. As seleções anteriores foram preservadas.';
      const tentar=criar('button','Tentar novamente');tentar.type='button';tentar.addEventListener('click',()=>{tentar.remove();carregar();});conteudo.append(tentar);
    }
  };
  carregar();
}
