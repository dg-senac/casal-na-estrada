import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import ts from 'typescript';
const js=ts.transpileModule(readFileSync('src/lib/tema.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {iniciarTema,normalizarTema,religarTemaAposTroca}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
assert.equal(normalizarTema('<script>'),'escuro');assert.equal(normalizarTema('claro'),'claro');
const dom=new JSDOM('<head><meta name="theme-color"></head><body><button data-alternar-tema hidden></button></body>',{url:'https://fixture.invalid',runScripts:'outside-only'});
globalThis.document=dom.window.document;globalThis.window=dom.window;globalThis.localStorage=dom.window.localStorage;
// O código do tema liga AbortController do escopo global; com elementos jsdom
// o signal precisa ser do mesmo realm (o do jsdom), senão o addEventListener recusa.
globalThis.AbortController=dom.window.AbortController;
localStorage.setItem('casal-tema-v1','claro');dom.window.eval(readFileSync('public/tema-inicial.js','utf8'));
assert.equal(document.documentElement.dataset.tema,'claro');iniciarTema();const b=document.querySelector('button');assert.equal(b.hidden,false);assert.equal(b.getAttribute('aria-pressed'),'true');b.click();assert.equal(document.documentElement.dataset.tema,'escuro');assert.equal(localStorage.getItem('casal-tema-v1'),'escuro');
window.dispatchEvent(new dom.window.StorageEvent('storage',{key:'casal-tema-v1',newValue:'claro'}));assert.equal(document.documentElement.dataset.tema,'claro');
document.documentElement.setAttribute('data-alto-contraste','');window.dispatchEvent(new dom.window.Event('acessibilidade:alterada'));assert.equal(document.querySelector('meta').content,'#000000');b.click();assert.ok(document.documentElement.hasAttribute('data-alto-contraste'));
const armazenar=localStorage.setItem.bind(localStorage);Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem(){throw Error('bloqueado');}}});b.click();assert.equal(document.documentElement.dataset.tema,'claro');
// Navegação suave (View Transitions): o swap traz o <html> do servidor sem
// data-tema e o tema-inicial.js não re-executa — religarTemaAposTroca
// (ligado em astro:after-swap) regrava o tema salvo antes da pintura.
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:dom.window.localStorage});
localStorage.setItem('casal-tema-v1','claro');document.documentElement.removeAttribute('data-tema');religarTemaAposTroca();assert.equal(document.documentElement.dataset.tema,'claro');
localStorage.setItem('casal-tema-v1','escuro');document.documentElement.removeAttribute('data-tema');religarTemaAposTroca();assert.equal(document.documentElement.dataset.tema,'escuro');
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem(){throw Error('bloqueado');}}});document.documentElement.removeAttribute('data-tema');religarTemaAposTroca();assert.equal(document.documentElement.dataset.tema,'escuro');
assert.ok(readFileSync('src/components/Header.astro','utf8').includes('astro:after-swap'));
const css=readFileSync('src/styles/identidade.css','utf8');assert.match(css,/:not\(\[data-alto-contraste\]\)/);assert.ok(!css.includes('filter:'));
const fonteBase=readFileSync('src/layouts/Base.astro','utf8');assert.ok(fonteBase.includes('tema-inicial.js'));assert.ok(fonteBase.includes('identidade.css'));assert.ok(!readFileSync('src/pages/admin.astro','utf8').includes('identidade.css'));
dom.window.close();console.log('Tema: inicialização antecipada, persistência, alternância, abas, armazenamento bloqueado, alto contraste e isolamento do admin aprovados.');
const luminancia = hex => {
 const canais=hex.match(/../g).map(n=>parseInt(n,16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
 return canais[0]*.2126+canais[1]*.7152+canais[2]*.0722;
};
for(const fg of ['28231d','3e352b','615649','685c4f','a9321c']) for(const bg of ['f3eee3','e9e2d5']) {
 const a=luminancia(fg),b=luminancia(bg);assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5);
}
console.log('Paleta clara: texto principal, secundário, notas e links >= 4.5:1 nos dois fundos principais.');

// A paleta do painel precisa vencer :root mesmo se global.css sair depois no build.
const admin=readFileSync('src/pages/admin.astro','utf8');
assert.match(admin, /<html lang="pt-BR" class="pn-admin">/);
assert.match(admin, /html\.pn-admin\s*\{\s*color-scheme: light;/);
assert.match(admin, /html\.pn-admin\s*\{[^}]*--paper: #ece5d6;[^}]*--ink: #16130e;/s);
assert.match(admin, /\.pn-body::after\s*\{ display: none; \}/);
assert.match(admin, /name="theme-color" content="#ece5d6"/);
assert.ok(!admin.includes('tema-inicial.js'));
console.log('Admin: paleta clara com especificidade superior a :root, controles claros e sem textura noturna.');
