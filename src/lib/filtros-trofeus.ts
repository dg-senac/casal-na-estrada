export function iniciarFiltrosTrofeus(raiz: ParentNode = document) {
  const form = raiz.querySelector<HTMLFormElement>('#filtros-trofeus');
  if (!form) return;
  const campos = ['ano', 'cidade', 'tipo'] as const;
  const itens = Array.from(raiz.querySelectorAll<HTMLElement>('[data-peca-filtro]'));
  const status = raiz.querySelector<HTMLElement>('#resultado-trofeus');
  const filtrar = () => {
    const valores = Object.fromEntries(campos.map(c => [c, (form.elements.namedItem(c) as HTMLSelectElement).value]));
    let total = 0;
    for (const item of itens) {
      const visivel = campos.every(c => !valores[c] || item.dataset[c] === valores[c]);
      item.hidden = !visivel;
      if (visivel) total++;
    }
    raiz.querySelectorAll<HTMLElement>('[data-grupo-filtro]').forEach(g => {
      g.hidden = !Array.from(g.querySelectorAll<HTMLElement>('[data-peca-filtro]')).some(i => !i.hidden);
    });
    if (status) status.textContent = total ? `${total} ${total === 1 ? 'peça encontrada' : 'peças encontradas'}.` : 'Nenhuma peça encontrada. Tente outros filtros ou limpe a seleção.';
  };
  form.hidden = false;
  form.addEventListener('change', filtrar);
  form.addEventListener('reset', () => { queueMicrotask(filtrar); });
  filtrar();
}
