import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import ts from 'typescript';
const js=ts.transpileModule(readFileSync('src/lib/animacoes.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {iniciarAnimacoes}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
for(const modo of ['normal','sistema','salvo','sem-observer','falha']) {
 const dom=new JSDOM('<div data-reveal></div><div data-reveal></div>');
 globalThis.window=dom.window;globalThis.document=dom.window.document;
 // Realm do jsdom: o signal do AbortController precisa ser do mesmo mundo dos
 // elementos, senão o addEventListener recusa a opção {signal}.
 globalThis.AbortController=dom.window.AbortController;
 const media={matches:modo==='sistema',addEventListener(t,fn){this.mudar=fn;}};
 window.matchMedia=()=>media;
 let callback,desconectou=false;
 class Observer {constructor(cb){if(modo==='falha')throw Error('falha');callback=cb;}observe(){}unobserve(){}disconnect(){desconectou=true;}}
 if(modo!=='sem-observer')window.IntersectionObserver=Observer;
 globalThis.IntersectionObserver=Observer;
 if(modo==='salvo')document.documentElement.setAttribute('data-reduzir-movimento','');
 iniciarAnimacoes();
 const root=document.documentElement,itens=[...document.querySelectorAll('[data-reveal]')];
 if(modo==='normal') {
  assert.ok(root.classList.contains('reveal-ativo'));callback([{isIntersecting:true,target:itens[0]}]);assert.ok(itens[0].classList.contains('is-in'));
  root.setAttribute('data-reduzir-movimento','');window.dispatchEvent(new window.Event('acessibilidade:alterada'));
  assert.ok(desconectou);assert.ok(!root.classList.contains('reveal-ativo'));
 } else assert.ok(!root.classList.contains('reveal-ativo'));
 assert.ok(itens.every(el=>el.classList.contains('is-in')));
 dom.window.close();
}
console.log('Animações: revelação, preferências salvas/sistema, mudança ao vivo, ausência e falha do observer aprovados.');
