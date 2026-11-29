import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const pasta=mkdtempSync(join(tmpdir(),'video-html-'));
try{
 const fixture=JSON.parse(readFileSync('scripts/dados-exemplo.json','utf8'));
 const arquivo='https://pjglrlullnchqazxpvyn.supabase.co/functions/v1/foto-publicada/v1/12345678-1234-1234-1234-123456789abc.mp4';
 fixture.posts[0].video_arquivo=arquivo;
 fixture.albuns[0].album_videos=[{titulo:'Vídeo local',arquivo,youtube:'https://youtu.be/dQw4w9WgXcQ',ordem:1}];
 const entrada=join(pasta,'fixture.json'),saida=join(pasta,'dist');writeFileSync(entrada,JSON.stringify(fixture));
 const build=spawnSync(process.execPath,['node_modules/astro/bin/astro.mjs','build','--outDir',saida],{encoding:'utf8',env:{...process.env,DADOS_FIXTURE:entrada,CONTEUDO_BUILD_URL:'',SITE_BASE:'/teste/'}});
 assert.equal(build.status,0,build.stdout+'\n'+build.stderr);
 for(const pagina of ['diario/primeira-volta-serra','galeria/gravata-motofest-2026','viagens/primeira-volta-serra']){
  const doc=new JSDOM(readFileSync(join(saida,pagina,'index.html'),'utf8')).window.document;
  const video=doc.querySelector('video');assert.ok(video,pagina);assert.equal(video.getAttribute('src'),arquivo);assert.ok(video.hasAttribute('controls'));assert.ok(video.hasAttribute('playsinline'));assert.equal(video.getAttribute('preload'),'metadata');assert.equal(doc.querySelector('iframe[src*="youtube"]'),null,'Arquivo tem prioridade sobre legado YouTube');
 }
 console.log('MP4/HTML: player nativo no diário, galeria e viagem; sem iframe quando há arquivo; build com subpasta aprovado.');
}finally{rmSync(pasta,{recursive:true,force:true});}
