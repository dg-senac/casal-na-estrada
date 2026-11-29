import assert from 'node:assert/strict';
import {File} from 'node:buffer';
import {JSDOM} from 'jsdom';
import {validarVideo,LIMITE_VIDEO,montarUploadVideo} from '../src/lib/video-upload.js';
import {respostaMidia,servirMidiaProtegida} from '../cloudflare/midia-protegida.mjs';
import {caminhoOrigemAssinada} from '../experiments/emergencia/assinatura-origem.mjs';
import {urlFotoPrivada} from '../src/lib/midia-privada.js';
const bytes=new Uint8Array([0,0,0,24,...new TextEncoder().encode('ftypisom'),0,0,0,0,...new TextEncoder().encode('mp42')]);
const arquivo=new File([bytes],'passeio.mp4',{type:'video/mp4'});
await validarVideo(arquivo);
for(const invalido of [new File([bytes],'v.html',{type:'video/mp4'}),new File(['não é vídeo'],'v.mp4',{type:'video/mp4'}),new File([bytes],'v.mp4',{type:'text/html'}),{name:'v.mp4',type:'video/mp4',size:LIMITE_VIDEO+1}])await assert.rejects(validarVideo(invalido));
const req=(range,method='GET')=>new Request('https://site.test/video.mp4',{method,headers:range?{Range:range}:{}});
const dados=new Uint8Array([0,1,2,3,4,5]);
for(const [range,esperado,corpo] of [['bytes=1-3','bytes 1-3/6',[1,2,3]],['bytes=-2','bytes 4-5/6',[4,5]],['bytes=4-','bytes 4-5/6',[4,5]],['bytes=0-999','bytes 0-5/6',[0,1,2,3,4,5]]]){
 const r=respostaMidia(req(range),dados,'video/mp4');assert.equal(r.status,206);assert.equal(r.headers.get('Content-Range'),esperado);assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],corpo);assert.equal(r.headers.get('Cache-Control'),'no-store');
}
for(const range of ['bytes=99-','bytes=5-1','bytes=-0','bytes=0-1,3-4','bytes=-','inválido'])assert.equal(respostaMidia(req(range),dados,'video/mp4').status,416);
assert.equal((await respostaMidia(req(null,'HEAD'),dados,'video/mp4').text()),'');
const caminho='v1/12345678-1234-1234-1234-123456789abc.mp4';
assert.ok(caminhoOrigemAssinada('/midia-worker/midia-rascunhos/'+caminho));assert.ok(urlFotoPrivada('https://fixture.invalid',caminho).endsWith('.mp4'));
const fechado={DB:{prepare:()=>({first:async()=>({manutencao:1})})}};
const r=await servirMidiaProtegida(new Request('https://site.test/midia-protegida/midia-rascunhos/'+caminho),fechado,()=>{throw Error('Não buscar em manutenção');});assert.equal(r.status,503);
const dom=new JSDOM('<div><input data-video-input type="file"><input data-video-valor value="antigo"><button data-video-remover></button><button data-video-previa></button><video hidden></video><p data-video-status></p></div>');
const bloco=dom.window.document.querySelector('div');const input=bloco.querySelector('input');let uploads=0,ocupacao=0;
montarUploadVideo(bloco,{enviar:async()=>{uploads++;return 'novo';},ocupado:n=>{ocupacao+=n;}});
assert.equal(bloco.querySelector('video').getAttribute('src'),null,'Prévia somente sob demanda');
Object.defineProperty(input,'files',{value:[arquivo],configurable:true});input.dispatchEvent(new dom.window.Event('change'));await new Promise(r=>setTimeout(r,20));
assert.equal(uploads,1);assert.equal(ocupacao,0);assert.equal(bloco.querySelector('[data-video-valor]').value,'novo');
bloco.querySelector('[data-video-remover]').click();assert.equal(bloco.querySelector('[data-video-valor]').value,'');
dom.window.close();
console.log('MP4: validação, upload, estado ocupado, prévia sob demanda, remoção, Range/HEAD, URL privada e manutenção aprovados.');
// Edge real em sandbox: assinatura, autorização e bytes MP4; nenhuma rede real.
const {readFileSync}=await import('node:fs');const vm=await import('node:vm');const {assinarOrigem}=await import('../experiments/emergencia/assinatura-origem.mjs');
let handler,publicado=true,leituras=0;
const segredo='fixture-segredo-mp4-apenas-local-00000000000000';
const contexto={Deno:{env:{get:n=>({MIDIA_WORKER_HMAC:segredo,SUPABASE_URL:'https://pjglrlullnchqazxpvyn.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fixture-nao-real'})[n]},serve:fn=>handler=fn},crypto,TextEncoder,TextDecoder,Response,Request,URL,Uint8Array,AbortController,setTimeout,clearTimeout,fetch:async(url)=>{
 if(url.endsWith('/origem_worker_consumir_nonce'))return Response.json(true);
 if(url.endsWith('/origem_worker_foto_publicada'))return Response.json(publicado);
 leituras++;return new Response(bytes,{headers:{'Content-Type':'video/mp4'}});
}};
vm.runInNewContext(readFileSync('supabase/functions/midia-worker/index.js','utf8'),contexto);
const path='/midia-worker/midia-rascunhos/'+caminho;
const pedido=async()=>new Request('https://pjglrlullnchqazxpvyn.supabase.co/functions/v1'+path,{headers:await assinarOrigem({segredo,caminho:path})});
let resposta=await handler(await pedido());assert.equal(resposta.status,200);assert.equal(resposta.headers.get('Content-Type'),'video/mp4');assert.equal((await resposta.arrayBuffer()).byteLength,bytes.length);
publicado=false;resposta=await handler(await pedido());assert.equal(resposta.status,404);assert.equal(leituras,1,'Não lê bytes do rascunho');
console.log('MP4/Edge: HMAC compatível, leitura de publicado e negativa de rascunho antes do Storage aprovados.');
