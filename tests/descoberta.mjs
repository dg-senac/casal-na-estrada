import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { JSDOM } from 'jsdom';
async function carregar(caminho) {
 const codigo = ts.transpileModule(readFileSync(caminho,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 return import(`data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`);
}
const { historiasRelacionadas, montarViagens, normalizar } = await carregar('src/lib/descoberta.ts');
const post = (id,extras={}) => ({id,body:'',data:{titulo:id,data:new Date('2026-01-01'),local:'Recife',uf:'PE',tipo:'relato',tags:[],rascunho:false,...extras}});
const atual=post('a',{tags:['Serra']});const outros=[atual,post('b',{local:'Outra',tags:['serra']}),post('c'),post('d',{rascunho:true}),post('e',{local:'Recife',uf:'BA'})];
assert.deepEqual(historiasRelacionadas(atual,outros).map(p=>p.id),['c','b','e']);
assert.equal(outros.length,5);assert.equal(normalizar('  Gravatá  '),'gravata');
const album={id:'album',registroId:'uuid-album',data:{rascunho:false}}, privado={id:'privado',registroId:'uuid-privado',data:{rascunho:true}};
const escolhido=post('a',{viagem:{ativa:true,albuns:['uuid-album','uuid-privado','inexistente'],trofeus:['uuid-t']}});
let viagens=montarViagens([escolhido,post('aviso',{tipo:'aviso',viagem:{ativa:true,albuns:[],trofeus:[]}}),post('oculto',{rascunho:true})],[album,privado],[{id:'t',registroId:'uuid-t',data:{rascunho:false}}]);
assert.equal(viagens.length,1);assert.deepEqual(viagens[0].albuns,[album]);assert.equal(viagens[0].trofeus.length,1);
assert.equal(montarViagens([atual],[album],[]).length,0,'Sem opt-in não cria página só por tipo/cidade');
assert.equal(montarViagens([post('sem-vinculos',{viagem:{ativa:true,albuns:[],trofeus:[]}})],[album],[])[0].albuns.length,0);
const { iniciarFiltrosTrofeus } = await carregar('src/lib/filtros-trofeus.ts');
const dom=new JSDOM(`<form id="filtros-trofeus" hidden>${['ano','cidade','tipo'].map((c,i)=>`<select name="${c}"><option value="">Todos</option><option value="${['2026','Recife','placa'][i]}">Escolha</option></select>`).join('')}<button type="reset">Limpar</button></form><p id="resultado-trofeus"></p><div data-grupo-filtro><article data-peca-filtro data-ano="2026" data-cidade="Recife" data-tipo="placa"></article></div><div data-grupo-filtro><article data-peca-filtro data-ano="2025" data-cidade="Olinda" data-tipo="trofeu"></article></div>`);
const doc=dom.window.document;iniciarFiltrosTrofeus(doc);const form=doc.querySelector('form');assert.equal(form.hidden,false);
form.elements.namedItem('ano').value='2026';form.dispatchEvent(new dom.window.Event('change'));assert.equal(doc.querySelectorAll('[data-peca-filtro]:not([hidden])').length,1);
form.elements.namedItem('cidade').value='Recife';form.elements.namedItem('tipo').value='placa';form.dispatchEvent(new dom.window.Event('change'));assert.match(doc.querySelector('[role="status"]')?.textContent ?? doc.querySelector('#resultado-trofeus').textContent,/1 peça/);
doc.querySelector('[data-peca-filtro]').dataset.tipo='trofeu';form.dispatchEvent(new dom.window.Event('change'));assert.match(doc.querySelector('#resultado-trofeus').textContent,/Nenhuma/);
form.reset();await new Promise(r=>queueMicrotask(r));assert.equal(doc.querySelectorAll('[data-peca-filtro]:not([hidden])').length,2);
console.log('OK: histórias relacionadas, vínculos explícitos, proteção de rascunhos e filtros combinados/reset.');
// Oráculo da regra anterior: refatoração deve preservar pontuação, desempates e entradas.
const referencia = (atual, posts, limite=3) => {
 const pontos = p => (normalizar(atual.data.local) && normalizar(atual.data.local)===normalizar(p.data.local) && normalizar(atual.data.uf)===normalizar(p.data.uf)?8:0)
  +p.data.tags.filter(t=>atual.data.tags.some(a=>normalizar(a)===normalizar(t))).length*3+(p.data.tipo===atual.data.tipo?1:0);
 return posts.filter(p=>p.id!==atual.id&&!p.data.rascunho).sort((a,b)=>pontos(b)-pontos(a)||b.data.data-a.data.data||a.id.localeCompare(b.id)).slice(0,limite);
};
const candidatos=Array.from({length:120},(_,i)=>post(String(i),{local:['Recife',' Gravatá ',''][i%3],uf:['PE','BA'][i%2],tags:[['Serra','serra'],['CAFÉ'],[],['Estrada',' café ']][i%4],data:new Date(2026,0,i%28+1),rascunho:i%7===0,tipo:i%2?'crônica':'relato'}));
const antes=JSON.stringify(candidatos);
for(const foco of candidatos.slice(0,20))for(const limite of [0,1,3,20,200])assert.deepEqual(historiasRelacionadas(foco,candidatos,limite),referencia(foco,candidatos,limite));
assert.equal(JSON.stringify(candidatos),antes,'Ordenação não altera conteúdo nem ordem de entrada');
console.log('Afinidade: 100 comparações com a regra anterior, acentos, tags repetidas, limites e desempates preservados.');
