const CHAVE = 'casal-acessibilidade-v1';
export interface Preferencias { texto: number; contraste: boolean; movimento: boolean }
export function normalizarPreferencias(valor: unknown): Preferencias {
  const v = (valor && typeof valor === 'object' ? valor : {}) as Partial<Preferencias>;
  return {texto: [100,115,130,150].includes(v.texto as number) ? v.texto! : 100, contraste: v.contraste === true, movimento: v.movimento === true};
}
let controleAcesso: AbortController | undefined;
export function iniciarAcessibilidade() {
  // View transitions: re-renderiza a cada página; o abort descarta os binds
  // de janela/dialogo da rodada anterior.
  controleAcesso?.abort();
  controleAcesso = new AbortController();
  const sinal = controleAcesso.signal;
  const root = document.documentElement;
  const dialog = document.querySelector<HTMLDialogElement>('#opcoes-acessibilidade');
  const botoes = [...document.querySelectorAll<HTMLButtonElement>('[data-acesso-abrir]')];
  let ultimoGatilho: HTMLButtonElement | undefined;
  if (!dialog || !botoes.length) return;
  const texto = dialog.querySelector<HTMLSelectElement>('#acesso-texto')!;
  const contraste = dialog.querySelector<HTMLInputElement>('#acesso-contraste')!;
  const movimento = dialog.querySelector<HTMLInputElement>('#acesso-movimento')!;
  const status = dialog.querySelector<HTMLElement>('[data-acesso-status]')!;
  let prefs = normalizarPreferencias(null);
  try { prefs = normalizarPreferencias(JSON.parse(localStorage.getItem(CHAVE) || 'null')); } catch { /* Navegação sem armazenamento continua funcional. */ }
  const aplicar = () => {
    root.style.fontSize = prefs.texto === 100 ? '' : `${prefs.texto}%`;
    root.toggleAttribute('data-alto-contraste', prefs.contraste);
    root.toggleAttribute('data-reduzir-movimento', prefs.movimento);
    texto.value = String(prefs.texto); contraste.checked = prefs.contraste; movimento.checked = prefs.movimento;
    window.dispatchEvent(new Event('acessibilidade:alterada'));
  };
  const salvar = () => {
    prefs = normalizarPreferencias({texto:Number(texto.value),contraste:contraste.checked,movimento:movimento.checked});
    aplicar();
    try { localStorage.setItem(CHAVE,JSON.stringify(prefs)); status.textContent = 'Preferências salvas neste navegador.'; }
    catch { status.textContent = 'Ajustes aplicados nesta página. O navegador não permitiu salvar.'; }
  };
  aplicar();
  for (const botao of botoes) {
    botao.hidden = false;
    botao.addEventListener('click', () => { ultimoGatilho = botao; if (!dialog.open) dialog.showModal(); });
  }
  dialog.querySelector('[data-acesso-fechar]')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    // Ao mudar a largura com o diálogo aberto, o gatilho original pode estar oculto.
    const visivel = (b: HTMLButtonElement) => b.getClientRects().length > 0;
    const alvo = ultimoGatilho && visivel(ultimoGatilho) ? ultimoGatilho : botoes.find(visivel);
    (alvo ?? document.querySelector<HTMLButtonElement>('.nav-toggle') ?? ultimoGatilho)?.focus();
  });
  for (const controle of [texto,contraste,movimento]) controle.addEventListener('change',salvar);
  dialog.querySelector('[data-acesso-restaurar]')!.addEventListener('click', () => {
    prefs = normalizarPreferencias(null); aplicar();
    try { localStorage.removeItem(CHAVE); } catch { /* Sem armazenamento. */ }
    status.textContent = 'Preferências restauradas. A preferência de movimento do dispositivo continua valendo.';
  });
  window.addEventListener('storage', event => {
    if (event.key !== CHAVE && event.key !== null) return;
    try { prefs = normalizarPreferencias(JSON.parse(event.newValue || 'null')); aplicar(); } catch { /* Dado inválido ignorado. */ }
  }, { signal: sinal });
}
