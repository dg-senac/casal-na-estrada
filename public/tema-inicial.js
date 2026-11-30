/* Executado antes da pintura; sem rede externa, credenciais ou cookies. */
(() => {
  let tema = 'escuro';
  try { if (localStorage.getItem('casal-tema-v1') === 'claro') tema = 'claro'; } catch { /* Armazenamento bloqueado: padrão escuro. */ }
  document.documentElement.dataset.tema = tema;
})();
