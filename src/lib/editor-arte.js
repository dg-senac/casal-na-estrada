/**
 * Arte do encontro: envio + recorte no próprio navegador.
 *
 * O visitante escolhe o flyer (galeria ou arquivo), recorta na proporção
 * que quiser e só a parte recortada vai para o bucket midia-rascunhos —
 * servida depois pela função foto-publicada, igual às capas. A URL final
 * é devolvida em raiz.lerArte() no momento de salvar o encontro.
 */
import { BUCKET_RASCUNHOS, urlFotoPrivada } from './midia-privada.js';

const RATIOS = [
  ['0', 'Livre'],
  ['1.7777777777777777', '16:9'],
  ['1.3333333333333333', '4:3'],
  ['1', '1:1'],
];

export function montarEditorArte(raiz, { client, registro = {}, base, vigente = () => true }) {
  const doc = raiz.ownerDocument;
  const criar = (tag, texto) => { const el = doc.createElement(tag); if (texto) el.textContent = texto; return el; };
  raiz.replaceChildren(criar('h3', 'Arte do encontro'));
  raiz.append(criar('p', 'Flyer oficial do evento — é a primeira coisa que a pessoa vê na agenda. Se a imagem for irregular, recorte aqui mesmo antes de salvar.'));

  let url = typeof registro.arte === 'string' && registro.arte.startsWith('https://') ? registro.arte : null;
  let enviando = false;

  // ---------- prévia da arte já salva ----------
  const preview = criar('div');
  preview.className = 'pn-arte-preview';
  const previewImg = doc.createElement('img');
  previewImg.alt = 'Arte atual do encontro';
  const previewTexto = criar('span');
  const previewTirar = criar('button', 'Remover arte');
  previewTirar.type = 'button';
  previewTirar.className = 'pn-btn pn-btn--claro';
  raiz.append(preview);

  const mostrarPreview = () => {
    preview.hidden = !url;
    if (url) { previewImg.src = url; previewTexto.textContent = 'Arte pronta — aparece no card e no detalhe do encontro.'; }
    else { previewImg.removeAttribute('src'); previewTexto.textContent = ''; }
  };

  // ---------- escolha do arquivo ----------
  const entrada = doc.createElement('input');
  entrada.type = 'file';
  entrada.accept = 'image/jpeg,image/png,image/webp';
  entrada.hidden = true;
  const zona = criar('button', 'Escolher imagem da galeria ou do celular');
  zona.type = 'button';
  zona.className = 'pn-arte-zona';
  const dica = criar('p', 'JPG, PNG ou WebP · depois você recorta antes de salvar.');
  dica.className = 'pn-arte-dica';
  raiz.append(zona, dica, entrada);

  // ---------- recorte ----------
  const recorte = criar('div');
  recorte.hidden = true;
  const canvas = doc.createElement('canvas');
  canvas.width = 720;
  canvas.height = 380;
  canvas.className = 'pn-arte-canvas';
  const ctx = canvas.getContext('2d');
  recorte.append(canvas);

  const barra = criar('div');
  barra.className = 'pn-arte-controles';
  const ratios = criar('div');
  ratios.className = 'pn-arte-ratios';
  const botoesRatio = RATIOS.map(([valor, rotulo]) => {
    const b = criar('button', rotulo);
    b.type = 'button';
    b.dataset.valor = valor;
    b.addEventListener('click', () => {
      for (const outro of botoesRatio) outro.classList.toggle('pn-ativo', outro === b);
      ratio = Number(valor);
      if (img) { ajustarProporcao(); garantirSelecao(); desenhar(); }
    });
    ratios.append(b);
    return b;
  });
  const zoomLabel = criar('label', 'Zoom ');
  zoomLabel.className = 'pn-arte-zoom';
  const zoom = doc.createElement('input');
  zoom.type = 'range';
  zoom.min = '1';
  zoom.max = '3';
  zoom.step = '0.05';
  zoom.value = '1';
  zoomLabel.append(zoom);
  const instrucao = criar('p', 'Arraste dentro do quadro para mover; puxe os cantos para redimensionar.');
  instrucao.className = 'pn-arte-dica';
  barra.append(ratios, zoomLabel, instrucao);
  recorte.append(barra);

  const acoes = criar('div');
  acoes.className = 'pn-arte-acoes';
  const btnRecortar = criar('button', 'Recortar e usar');
  btnRecortar.type = 'button';
  btnRecortar.className = 'pn-btn';
  const btnTrocar = criar('button', 'Trocar imagem');
  btnTrocar.type = 'button';
  btnTrocar.className = 'pn-btn pn-btn--claro';
  acoes.append(btnRecortar, btnTrocar);
  recorte.append(acoes);
  raiz.append(recorte);

  const status = criar('p');
  status.setAttribute('role', 'status');
  status.className = 'pn-arte-status';
  raiz.append(status);
  const dizer = (texto) => { status.textContent = texto; };

  // ---------- estado do recorte ----------
  let img = null;
  let zoomValor = 1;
  let ratio = 0;
  let sel = { x: 0, y: 0, w: 0, h: 0 };
  let caixa = { x: 0, y: 0, w: 0, h: 0 };
  let arrasto = null;

  const ajustarCanvas = () => {
    const larg = Math.min(raiz.clientWidth || 720, 720);
    canvas.width = Math.max(320, larg);
    canvas.height = Math.round(canvas.width * 0.52);
  };

  const calcularCaixa = () => {
    const escala = Math.min(canvas.width / img.width, canvas.height / img.height) * 0.94;
    const s = escala * zoomValor;
    const w = img.width * s;
    const h = img.height * s;
    caixa = { x: (canvas.width - w) / 2, y: (canvas.height - h) / 2, w, h };
  };

  const garantirSelecao = () => {
    const alvo = ratio || img.width / img.height;
    let w = caixa.w;
    let h = w / alvo;
    if (h > caixa.h) { h = caixa.h; w = h * alvo; }
    sel = { x: caixa.x + (caixa.w - w) / 2, y: caixa.y + (caixa.h - h) / 2, w, h };
  };

  const ajustarProporcao = () => {
    if (!ratio) return;
    let w = sel.w;
    let h = w / ratio;
    if (h > caixa.h) { h = caixa.h; w = h * ratio; }
    sel = { x: sel.x + (sel.w - w) / 2, y: sel.y + (sel.h - h) / 2, w, h };
  };

  const limitar = (s) => {
    s.w = Math.max(40, Math.min(s.w, caixa.w));
    s.h = Math.max(40, Math.min(s.h, caixa.h));
    s.x = Math.max(caixa.x, Math.min(s.x, caixa.x + caixa.w - s.w));
    s.y = Math.max(caixa.y, Math.min(s.y, caixa.y + caixa.h - s.h));
    return s;
  };

  const desenhar = () => {
    if (!img) return;
    calcularCaixa();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#191512';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, caixa.x, caixa.y, caixa.w, caixa.h);
    ctx.fillStyle = 'rgba(10,8,6,.6)';
    ctx.fillRect(0, 0, canvas.width, sel.y);
    ctx.fillRect(0, sel.y + sel.h, canvas.width, canvas.height - (sel.y + sel.h));
    ctx.fillRect(0, sel.y, sel.x, sel.h);
    ctx.fillRect(sel.x + sel.w, sel.y, canvas.width - (sel.x + sel.w), sel.h);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(sel.x, sel.y, sel.w, sel.h);
    ctx.strokeStyle = 'rgba(255,255,255,.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sel.x + sel.w / 3, sel.y);
    ctx.lineTo(sel.x + sel.w / 3, sel.y + sel.h);
    ctx.moveTo(sel.x + (2 * sel.w) / 3, sel.y);
    ctx.lineTo(sel.x + (2 * sel.w) / 3, sel.y + sel.h);
    ctx.moveTo(sel.x, sel.y + sel.h / 3);
    ctx.lineTo(sel.x + sel.w, sel.y + sel.h / 3);
    ctx.moveTo(sel.x, sel.y + (2 * sel.h) / 3);
    ctx.lineTo(sel.x + sel.w, sel.y + (2 * sel.h) / 3);
    ctx.stroke();
    const t = 12;
    ctx.fillStyle = '#fff';
    for (const [hx, hy] of [[sel.x, sel.y], [sel.x + sel.w, sel.y], [sel.x, sel.y + sel.h], [sel.x + sel.w, sel.y + sel.h]]) {
      ctx.fillRect(hx - t / 2, hy - t / 2, t, t);
      ctx.strokeStyle = '#a9321c';
      ctx.lineWidth = 2;
      ctx.strokeRect(hx - t / 2, hy - t / 2, t, t);
    }
  };

  const ponto = (ev) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) * canvas.width) / r.width, y: ((ev.clientY - r.top) * canvas.height) / r.height };
  };

  const alvoCanto = (p) => {
    const t = 16;
    for (const [nome, hx, hy] of [
      ['se', sel.x + sel.w, sel.y + sel.h],
      ['sw', sel.x, sel.y + sel.h],
      ['ne', sel.x + sel.w, sel.y],
      ['nw', sel.x, sel.y],
    ]) {
      if (Math.abs(p.x - hx) <= t && Math.abs(p.y - hy) <= t) return nome;
    }
    if (p.x >= sel.x && p.x <= sel.x + sel.w && p.y >= sel.y && p.y <= sel.y + sel.h) return 'mover';
    return null;
  };

  canvas.addEventListener('pointerdown', (ev) => {
    if (!img) return;
    const modo = alvoCanto(ponto(ev));
    if (!modo) return;
    canvas.setPointerCapture(ev.pointerId);
    arrasto = { modo, px: ponto(ev).x, py: ponto(ev).y, ini: { ...sel } };
    ev.preventDefault();
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!arrasto) return;
    const p = ponto(ev);
    const dx = p.x - arrasto.px;
    const dy = p.y - arrasto.py;
    const ini = arrasto.ini;
    if (arrasto.modo === 'mover') {
      sel = limitar({ ...ini, x: ini.x + dx, y: ini.y + dy });
    } else {
      const leste = arrasto.modo.includes('e');
      const sul = arrasto.modo.includes('s');
      const opx = leste ? ini.x : ini.x + ini.w;
      const opy = sul ? ini.y : ini.y + ini.h;
      let w = Math.abs(p.x - opx);
      let h = Math.abs(p.y - opy);
      if (ratio) h = w / ratio;
      let x = leste ? opx : opx - w;
      let y = sul ? opy : opy - h;
      if (x < caixa.x) { w -= caixa.x - x; x = caixa.x; if (ratio) h = w / ratio; y = sul ? opy : opy - h; }
      if (y < caixa.y) { h -= caixa.y - y; y = caixa.y; if (ratio) { w = h * ratio; x = leste ? opx : opx - w; } }
      if (x + w > caixa.x + caixa.w) { w = caixa.x + caixa.w - x; if (ratio) h = w / ratio; }
      if (y + h > caixa.y + caixa.h) { h = caixa.y + caixa.h - y; if (ratio) w = h * ratio; }
      sel = limitar({ x, y, w: Math.max(40, w), h: Math.max(40, h) });
      if (ratio) {
        const fx = leste ? ini.x : ini.x + ini.w;
        const fy = sul ? ini.y : ini.y + ini.h;
        sel.x = leste ? fx : fx - sel.w;
        sel.y = sul ? fy : fy - sel.h;
        sel = limitar(sel);
      }
    }
    desenhar();
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { arrasto = null; });

  zoom.addEventListener('input', () => {
    if (!img) return;
    const cx = sel.x + sel.w / 2;
    const cy = sel.y + sel.h / 2;
    zoomValor = Number(zoom.value);
    calcularCaixa();
    sel = limitar({ x: cx - sel.w / 2, y: cy - sel.h / 2, w: sel.w, h: sel.h });
    desenhar();
  });

  // ---------- arquivo ----------
  const abrirArquivo = (arquivo) => {
    if (!arquivo) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(arquivo.type)) {
      dizer('O arquivo precisa ser uma foto (JPG, PNG ou WEBP).');
      return;
    }
    if (arquivo.size > 10 * 1024 * 1024) { dizer('A imagem deve ter no máximo 10 MB.'); return; }
    const leitor = new FileReader();
    leitor.onload = () => {
      const i = new Image();
      i.onload = () => {
        if (!vigente()) return;
        img = i;
        zoomValor = 1;
        zoom.value = '1';
        recorte.hidden = false;
        ajustarCanvas();
        calcularCaixa();
        garantirSelecao();
        desenhar();
        dizer('Ajuste o recorte e clique em “Recortar e usar”.');
      };
      i.onerror = () => dizer('Não consegui abrir essa imagem. Tente outra.');
      i.src = String(leitor.result);
    };
    leitor.readAsDataURL(arquivo);
  };

  zona.addEventListener('click', () => entrada.click());
  entrada.addEventListener('change', () => { abrirArquivo(entrada.files?.[0]); entrada.value = ''; });

  btnTrocar.addEventListener('click', () => entrada.click());

  btnRecortar.addEventListener('click', async () => {
    if (!img || enviando) return;
    const escala = caixa.w / img.width;
    const sx = (sel.x - caixa.x) / escala;
    const sy = (sel.y - caixa.y) / escala;
    const sw = sel.w / escala;
    const sh = sel.h / escala;
    const saida = doc.createElement('canvas');
    const maxLado = 1600;
    saida.width = Math.min(Math.round(sw), maxLado);
    saida.height = Math.max(1, Math.round((saida.width * sh) / sw));
    saida.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, saida.width, saida.height);
    const blob =
      (await new Promise((ok) => saida.toBlob(ok, 'image/webp', 0.86))) ??
      (await new Promise((ok) => saida.toBlob(ok, 'image/jpeg', 0.86)));
    if (!blob) { dizer('Não consegui gerar a imagem recortada.'); return; }
    enviando = true;
    btnRecortar.disabled = true;
    dizer('Enviando a arte…');
    try {
      const extensao = blob.type === 'image/webp' ? 'webp' : 'jpg';
      const nome = `v1/${crypto.randomUUID()}.${extensao}`;
      const { error } = await client.storage.from(BUCKET_RASCUNHOS).upload(nome, blob, {
        contentType: blob.type || 'image/jpeg',
        cacheControl: '0',
        upsert: false,
      });
      if (error) throw new Error(error.message);
      if (!vigente()) return;
      url = urlFotoPrivada(base, nome);
      mostrarPreview();
      dizer(`Arte recortada (${saida.width}×${saida.height}px) — não esqueça de salvar o encontro.`);
    } catch (erro) {
      if (vigente()) dizer(`Não consegui enviar a arte: ${erro.message ?? erro}. Tente de novo.`);
    } finally {
      enviando = false;
      btnRecortar.disabled = false;
    }
  });

  previewTirar.addEventListener('click', () => {
    if (enviando) return;
    url = null;
    img = null;
    recorte.hidden = true;
    mostrarPreview();
    dizer('Arte removida — salve o encontro para confirmar.');
  });

  raiz.lerArte = () => {
    if (enviando) throw new Error('Aguarde o envio da arte terminar antes de salvar.');
    return { arte: url };
  };

  mostrarPreview();
}
