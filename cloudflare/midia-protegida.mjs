import {buscarOrigemAssinada} from './origem-assinada.mjs';
import {caminhoOrigemAssinada} from '../experiments/emergencia/assinatura-origem.mjs';
function negar(status){return new Response(null,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});}
/** Router chama somente depois de verificar manutenção. Helper revalida D1. */
export async function servirMidiaProtegida(request,env,buscar=fetch){
 const u=new URL(request.url);
 if(!['GET','HEAD'].includes(request.method))return negar(405);
 if(u.search||!u.pathname.startsWith('/midia-protegida/'))return negar(404);
 const caminho='/midia-worker/'+u.pathname.slice('/midia-protegida/'.length);
 if(!caminhoOrigemAssinada(caminho))return negar(404);
 try{
  const {bytes,tipo}=await buscarOrigemAssinada(caminho,env,buscar);
  if ((tipo === 'video/mp4') !== caminho.endsWith('.mp4')) return negar(404);
  return respostaMidia(request, bytes, tipo);
 }catch{return negar(503);}
}

/** Um único intervalo: permite busca no player sem cache público do vídeo. */
export function respostaMidia(request, bytes, tipo) {
 const headers=new Headers({'Content-Type':tipo,'Content-Length':String(bytes.length),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; sandbox"});
 if(tipo==='video/mp4')headers.set('Accept-Ranges','bytes');
 const range=request.headers.get('Range');
 if(tipo==='video/mp4' && request.method==='GET' && range) {
  const m=/^bytes=(\d*)-(\d*)$/.exec(range);
  let inicio=0,fim=bytes.length-1;
  if(m && (m[1]||m[2])) {
   if(m[1]){inicio=Number(m[1]);if(m[2])fim=Math.min(fim,Number(m[2]));}
   else inicio=Math.max(0,bytes.length-Number(m[2]));
  }
  if(!m || !(m[1]||m[2]) || !Number.isSafeInteger(inicio)||!Number.isSafeInteger(fim)||inicio>fim||inicio>=bytes.length) {
   headers.set('Content-Range',`bytes */${bytes.length}`);headers.set('Content-Length','0');return new Response(null,{status:416,headers});
  }
  const parte=bytes.slice(inicio,fim+1);headers.set('Content-Length',String(parte.length));headers.set('Content-Range',`bytes ${inicio}-${fim}/${bytes.length}`);
  return new Response(parte,{status:206,headers});
 }
 return new Response(request.method==='HEAD'?null:bytes,{headers});
}
