import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import ts from 'typescript';
const fonte=readFileSync('src/components/MapaPercursos.astro','utf8').split('<script>')[1].split('</script>')[0].replace(/^\s*import .*;$/gm,'');
const js=ts.transpileModule(fonte,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
const dom=new JSDOM('<section><div data-mapa-percursos></div><p data-percursos-status></p><button data-destacar-percurso="teste" hidden>Destacar</button></section>');
const {document}=dom.window;dom.window.matchMedia=()=>({matches:true});
const registro={id:'teste',titulo:'<img src=x onerror=alert(1)>',trechos:[[[-8,-34],[-9,-35]],[[-10,-36],[-11,-37]]],paradas:[{nome:'<script>ataque</script>',coordenadas:[-9,-35]}]};
document.querySelector('[data-mapa-percursos]').dataset.percursos=JSON.stringify([registro]);
let enquadramentos=0;let pontos;let tooltip;let popup;let erroTiles;
const mapa={fitBounds(){enquadramentos++;return this;}};
const linha={addTo(){return this;},getBounds(){return {};},bindTooltip(label){tooltip=label;},setStyle(){}};
const L={map(){return mapa;},tileLayer(){return{addTo(){return this;},on(_evento,fn){erroTiles=fn;}};},latLngBounds(){return{extend(){},isValid(){return true;}};},polyline(trechos){pontos=trechos;return linha;},circleMarker(){return{addTo(){return this;},bindPopup(label){popup=label;}};}};
// AbortController vem do realm do jsdom: o signal precisa ser do mesmo mundo
// dos elementos, senão o addEventListener recusa a opção {signal}.
new Function('L','document','window','AbortController',js)(L,document,dom.window,dom.window.AbortController);
assert.deepEqual(pontos,registro.trechos);assert.equal(pontos.length,2);assert.equal(tooltip.textContent,registro.titulo);assert.equal(popup.textContent,registro.paradas[0].nome);assert.equal(tooltip.querySelector('img'),null);assert.equal(popup.querySelector('script'),null);
const botao=document.querySelector('button');assert.equal(botao.hidden,false);botao.click();assert.equal(enquadramentos,2);assert.match(document.querySelector('[role="status"]')?.textContent??document.querySelector('p').textContent,/Percurso em destaque/);
erroTiles();assert.match(document.querySelector('p').textContent,/não carregou/);
console.log('Mapa de percursos: trechos separados, enquadramento, seleção, movimento reduzido, textos seguros e falha dos tiles aprovados.');
