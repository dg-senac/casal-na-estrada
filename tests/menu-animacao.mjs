// Menu do cabeçalho: abertura com animação (não só o hidden seco),
// hambúrguer virando X, links em cascata e guarda de movimento reduzido.
import fs from 'node:fs';

const fonte = fs.readFileSync('src/components/Header.astro', 'utf8');
const ok = (cond, msg) => {
  if (!cond) {
    console.error('FALHOU:', msg);
    process.exit(1);
  }
};

// Abre/fecha pela classe .is-open, mantendo hidden como estado final.
ok(fonte.includes("menu.classList.add('is-open')"), 'JS adiciona .is-open ao abrir');
ok(fonte.includes("menu.classList.remove('is-open')"), 'JS remove .is-open ao fechar');
ok(fonte.includes('max-height: 0'), 'painel inicia com max-height 0');
ok(fonte.includes('.menu-mobile.is-open'), 'regra de estado .menu-mobile.is-open');

// Hambúrguer vira X enquanto aberto.
ok(fonte.includes('rotate(45deg)') && fonte.includes('rotate(-45deg)'), 'barras viram X');

// Links entram em cascata (delays escalonados).
ok(/menu-mobile__link:nth-child\(8\)/.test(fonte), 'cascata até o 8º link');
ok(fonte.includes('transition-delay: 0.56s'), 'rodapé do menu entra por último');

// Movimento reduzido: animação desligada no CSS e no JS.
ok(fonte.includes('prefers-reduced-motion: reduce'), 'guarda prefers-reduced-motion no CSS');
ok(fonte.includes("(prefers-reduced-motion: reduce)'"), 'guarda prefers-reduced-motion no JS');

// Fecho guardado: só some depois da animação e só se continuar fechado
// (clique rápido no meio não fecha por engano).
ok(
  fonte.includes("getAttribute('aria-expanded') === 'false') menu.hidden = true"),
  'timeout do fecho confere aria-expanded antes de esconder'
);

console.log('Menu do cabeçalho: abertura animada, cascata, X, fecho guardado e movimento reduzido aprovados.');
