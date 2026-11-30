import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const ler=p=>new JSDOM(readFileSync(`dist/${p}/index.html`,'utf8')).window.document;
for (const caminho of ['galeria/gravata-motofest-2026','trofeus/2026-10-gravata-motofest-5','viagens/encontro-no-agreste','diario/encontro-no-agreste']) {
 const doc=ler(caminho);const link=doc.querySelector('a[href^="https://wa.me/?text="]');
 assert.ok(link,`WhatsApp em ${caminho}`);assert.equal(link.target,'_blank');assert.ok(link.rel.includes('noopener'));
 const texto=new URL(link.href).searchParams.get('text');assert.ok(texto.includes(caminho));assert.ok(!texto.includes('localhost'));
}
const diario=ler('diario/encontro-no-agreste');
assert.ok([...diario.querySelectorAll('h2')].some(h=>h.textContent==='Histórias relacionadas'));
assert.ok(diario.querySelector('a[href$="/viagens/encontro-no-agreste"]'));
const viagem=ler('viagens/encontro-no-agreste');
for(const id of ['historia','percurso','recordacoes']) assert.equal(viagem.getElementById(id),null,'Sem seções vazias ou repetição do texto');
assert.ok(viagem.querySelector('a[href$="/diario/encontro-no-agreste"]'));
const completa=ler('viagens/primeira-volta-serra');assert.ok(completa.getElementById('recordacoes'));assert.ok(completa.querySelector('a[href$="/galeria/gravata-motofest-2026"]'));assert.ok(completa.querySelector('a[href$="/trofeus/2026-10-gravata-motofest-5"]'));
const lista=ler('viagens');assert.equal(lista.querySelectorAll('.viagens article').length,2);
const sala=ler('trofeus');assert.ok(sala.querySelector('#filtros-trofeus[hidden]'));assert.ok(sala.querySelector('[role="status"][aria-live="polite"]'));assert.equal(sala.querySelectorAll('[data-peca-filtro]').length,2);
assert.equal(sala.querySelectorAll('[data-peca-filtro][data-tipo="construcao"]').length,1);
console.log('HTML: WhatsApp nas quatro áreas, descoberta no menu/diário, páginas de viagem e filtros incluindo LEGO aprovados.');
