import { mkdtempSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { lerConteudoBuild, URL_CONTEUDO_BUILD } from '../src/lib/conteudo-build.js';
import { reescreverMidiaCloudflare } from './reescrever-midia-cloudflare.mjs';

// Prévia somente: não reutilizar o publicador nem os backups do Worker.
if (process.env.VERCEL_ENV !== 'preview') throw Error('Este build é exclusivo de preview da Vercel.');
if (process.env.DADOS_FIXTURE) throw Error('Prévia remota não aceita dados fictícios.');
const host = process.env.VERCEL_URL;
if (!host || !/^[a-z0-9-]+\.vercel\.app$/.test(host)) throw Error('Host de preview inválido.');
const publico = JSON.parse(readFileSync('cloudflare/supabase-publico.json', 'utf8'));
const temporario = mkdtempSync(join(tmpdir(), 'casal-vercel-'));
// Nunca deixar um build anterior ser servido após falha de leitura.
rmSync('dist', { recursive: true, force: true });
try {
  const dados = await lerConteudoBuild(URL_CONTEUDO_BUILD);
  const snapshot = join(temporario, 'publicado.json');
  writeFileSync(snapshot, JSON.stringify(dados), { mode: 0o600 });
  const env = {
    ...process.env,
    SITE_URL: `https://${host}`, SITE_BASE: '/',
    PUBLIC_SUPABASE_URL: publico.url, PUBLIC_SUPABASE_ANON_KEY: publico.anonKey,
    PUBLIC_EMERGENCIA_PARALELO: '',
    CONTEUDO_BUILD_URL: URL_CONTEUDO_BUILD, CONTEUDO_BUILD_SNAPSHOT: snapshot,
  };
  const resultado = spawnSync(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build'], { stdio: 'inherit', env });
  if (resultado.status !== 0) throw Error('Build da prévia falhou.');
  await reescreverMidiaCloudflare('dist');
  // Não disponibilizar uma segunda entrada de login antes da migração das APIs.
  rmSync('dist/admin', { recursive: true, force: true });
  writeFileSync('dist/robots.txt', 'User-agent: *\nDisallow: /\n');
  // Retirar os artefatos específicos de outros provedores e mapas de busca.
  for (const arquivo of readdirSync('dist')) {
    if (arquivo.startsWith('sitemap') || arquivo === '_headers' || arquivo === '_redirects') rmSync(join('dist', arquivo), { force: true });
  }
  console.log('Prévia Vercel pronta: conteúdo publicado; admin permanece na origem atual.');
} catch (erro) {
  rmSync('dist', { recursive: true, force: true });
  throw erro;
} finally {
  rmSync(temporario, { recursive: true, force: true });
}
