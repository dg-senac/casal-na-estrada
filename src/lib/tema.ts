export const normalizarTema = (valor: unknown): 'claro' | 'escuro' => valor === 'claro' ? 'claro' : 'escuro';
let controleTema: AbortController | undefined;
export function iniciarTema() {
  // View transitions: cada página re-renderiza o botão; o abort descarta os
  // listeners de janela da rodada anterior (nada se acumula).
  controleTema?.abort();
  controleTema = new AbortController();
  const sinal = controleTema.signal;
  const root = document.documentElement;
  const botao = document.querySelector<HTMLButtonElement>('[data-alternar-tema]');
  if (!botao) return;
  let tema = normalizarTema(root.dataset.tema);
  const aplicar = () => {
    root.dataset.tema = tema;
    botao.setAttribute('aria-pressed', String(tema === 'claro'));
    botao.setAttribute('aria-label', tema === 'claro' ? 'Ativar modo escuro' : 'Ativar modo claro');
    botao.textContent = tema === 'claro' ? '☾ Modo escuro' : '☀ Modo claro';
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) meta.content = root.hasAttribute('data-alto-contraste') ? '#000000' : tema === 'claro' ? '#f3eee3' : '#15120e';
  };
  aplicar();botao.hidden = false;
  botao.addEventListener('click', () => {
    tema = tema === 'escuro' ? 'claro' : 'escuro';aplicar();
    try { localStorage.setItem('casal-tema-v1', tema); } catch { /* A troca continua funcionando nesta página. */ }
  }, { signal: sinal });
  window.addEventListener('storage', event => {
    if (event.key !== 'casal-tema-v1' && event.key !== null) return;
    tema = normalizarTema(event.newValue);aplicar();
  }, { signal: sinal });
  window.addEventListener('acessibilidade:alterada', aplicar, { signal: sinal });
}
