/** Melhoria progressiva: sem JS/observer o conteúdo permanece visível. */
let controleAnim: AbortController | undefined;
let observerAnterior: IntersectionObserver | undefined;
export function iniciarAnimacoes() {
  // View transitions: a cada página nova o observer e os listeners de janela
  // da rodada anterior são descartados antes de religar o reveal.
  controleAnim?.abort();
  observerAnterior?.disconnect();
  controleAnim = new AbortController();
  const sinal = controleAnim.signal;
  const root = document.documentElement;
  const itens = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];
  const sistema = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduzir = () => sistema.matches || root.hasAttribute('data-reduzir-movimento');
  let observer: IntersectionObserver | undefined;
  const finalizar = () => {
    observer?.disconnect();
    root.classList.remove('reveal-ativo');
    itens.forEach(el => el.classList.add('is-in'));
  };
  if (reduzir() || !('IntersectionObserver' in window)) { finalizar(); return; }
  try {
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.add('is-in');
        observer?.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -5% 0px', threshold: 0.05 });
    observerAnterior = observer;
    itens.forEach(el => observer!.observe(el));
    root.classList.add('reveal-ativo');
  } catch { finalizar(); }
  // Desativar é imediato; reativar não esconde novamente algo já lido.
  const atualizar = () => { if (reduzir()) finalizar(); };
  sistema.addEventListener('change', atualizar, { signal: sinal });
  window.addEventListener('acessibilidade:alterada', atualizar, { signal: sinal });
}
