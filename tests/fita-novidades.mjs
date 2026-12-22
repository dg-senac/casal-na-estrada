import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// A fita mora no topo do site público, antes do cabeçalho.
const base = readFileSync('src/layouts/Base.astro', 'utf8');
assert.ok(base.includes('<FitaNovidades />'), 'Base deve renderizar a fita');
assert.ok(base.indexOf('<FitaNovidades />') < base.indexOf('<Header />'), 'fita antes do cabeçalho');
assert.ok(base.indexOf('skip-link') < base.indexOf('<FitaNovidades />'), 'skip-link continua primeiro');

const fita = readFileSync('src/components/FitaNovidades.astro', 'utf8');

// Rolagem infinita da esquerda para a direita: cópias idênticas e translate
// da metade para zero (o salto do fim para o início é invisível).
assert.match(fita, /translateX\(-50%\)/);
assert.match(fita, /translateX\(0\)/);
assert.match(fita, /aria-hidden=\{copia === 1 \? 'true' : undefined\}/);

// Pausa para ler e clicar; movimento reduzido vira pista rolável na mão.
assert.match(fita, /animation-play-state: paused/);
assert.match(fita, /data-reduzir-movimento/);
assert.match(fita, /prefers-reduced-motion: reduce/);

// Conteúdo vem dos dados publicados (quem publica pelo painel atualiza a
// fita) e o status editorial das viagens está marcado para sair quando voltar.
assert.match(fita, /postsNoAr\(await carregarPosts\(\)\)/);
assert.match(fita, /carregarAlbuns/);
assert.match(fita, /carregarEncontros/);
assert.match(fita, /viagens em manutenção/);

// Lista real de links (acessível), com selo visível.
assert.match(fita, /<ul class="fita__lista"/);
assert.match(fita, /<a href=\{item\.href\}>/);
assert.match(fita, /fita__selo/);

console.log('Fita de novidades: topo do site, loop à direita, cópia oculta, pausa, movimento reduzido e conteúdo dos dados publicados aprovados.');
