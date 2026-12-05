import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const script='scripts/build-vercel-previa.mjs';
for(const ambiente of ['production','development','']) {
 const r=spawnSync(process.execPath,[script],{encoding:'utf8',env:{...process.env,VERCEL_ENV:ambiente}});
 assert.notEqual(r.status,0);assert.match(r.stderr,/exclusivo de preview/);
}
const r=spawnSync(process.execPath,[script],{encoding:'utf8',env:{...process.env,VERCEL_ENV:'preview',DADOS_FIXTURE:'scripts/dados-exemplo.json'}});
assert.notEqual(r.status,0);assert.match(r.stderr,/não aceita dados fictícios/);
const config=JSON.parse(readFileSync('vercel.json','utf8'));
assert.equal(config.redirects[0].source,'/admin/:path*');assert.equal(config.redirects[0].permanent,false);
assert.ok(config.headers[0].headers.some(h=>h.key==='X-Robots-Tag'&&h.value.includes('noindex')));
console.log('Vercel: produção recusada, fixtures remotas negadas, admin na origem e noindex configurado. Sem rede.');
