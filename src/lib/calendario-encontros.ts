import type { Encontro } from './dados';

/** RFC 5545 TEXT: impede que conteúdo editorial injete propriedades no arquivo. */
export function textoCalendario(valor: string): string {
  return valor.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
}
/** Máximo de 75 octetos por linha, sem quebrar caracteres UTF-8. */
export function dobrarLinhaCalendario(linha: string): string {
  const encoder = new TextEncoder();
  const partes: string[] = [];
  let atual = ''; let bytes = 0;
  for (const caractere of linha) {
    const tamanho = encoder.encode(caractere).length;
    if (bytes + tamanho > 75) { partes.push(atual); atual = ' '; bytes = 1; }
    atual += caractere; bytes += tamanho;
  }
  partes.push(atual);
  return partes.join('\r\n');
}
const dia = (data: Date) => {
  if (!Number.isFinite(data.valueOf())) throw new Error('Data inválida no calendário');
  return `${data.getFullYear()}${String(data.getMonth()+1).padStart(2,'0')}${String(data.getDate()).padStart(2,'0')}`;
};
const utc = (data: Date) => data.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
const seguinte = (data: Date) => new Date(data.getFullYear(), data.getMonth(), data.getDate()+1, 12);

function linhasEvento(encontro: Encontro, endereco: string, agora: Date): string[] {
  const { data } = encontro;
  const inicio = dia(data.inicio);
  const fim = data.fim && data.fim >= data.inicio ? data.fim : data.inicio;
  const hora = data.horaInicio && /^([01]\d|2[0-3]):[0-5]\d$/.test(data.horaInicio) ? data.horaInicio : undefined;
  const horaFim = data.horaFim && /^([01]\d|2[0-3]):[0-5]\d$/.test(data.horaFim) ? data.horaFim : undefined;
  const instante = (d: Date, h: string) => new Date(`${dia(d).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')}T${h}:00-03:00`);
  const inicioComHora = instante(data.inicio, hora || '00:00');
  const fimComHora = horaFim ? instante(fim, horaFim) : undefined;
  const terminoValido = fimComHora && fimComHora > inicioComHora ? fimComHora : undefined;
  const link = new URL(endereco);
  if (!['https:', 'http:'].includes(link.protocol)) throw new Error('Endereço inválido para o evento');
  const descricao = [
    'Agenda do Casal na Estrada. Confira a situação e a fonte oficial antes de sair.',
    data.cancelado ? `CANCELADO: ${data.motivoCancelamento || 'O encontro não vai mais acontecer.'}` : !data.confirmado ? 'Evento a confirmar.' : '',
    terminoValido ? `Término às ${horaFim}, horário de Recife (UTC−03).${!hora ? ' Início sem horário informado; referência à meia-noite.' : ''}` : hora ? 'Horário de início em Recife (UTC−03). O horário de encerramento não foi informado.' : 'Evento sem horário informado: salvo como dia inteiro.',
    data.fim ? `Período informado: ${data.inicio.toLocaleDateString('pt-BR')} a ${fim.toLocaleDateString('pt-BR')}.` : '',
    data.observacao || '',
    'Este arquivo é uma cópia: alterações e cancelamentos não são sincronizados automaticamente.',
    link.href,
  ].filter(Boolean).join('\n\n');
  return [
    'BEGIN:VEVENT', `UID:encontro-${encodeURIComponent(encontro.id)}@casal-na-estrada`, `DTSTAMP:${utc(agora)}`,
    ...((hora || terminoValido) ? [`DTSTART:${utc(inicioComHora)}`, ...(terminoValido ? [`DTEND:${utc(terminoValido)}`] : [])]
      : [`DTSTART;VALUE=DATE:${inicio}`, `DTEND;VALUE=DATE:${dia(seguinte(fim))}`]),
    `SUMMARY:${textoCalendario(data.nome)}`,
    `LOCATION:${textoCalendario([data.local, data.cidade, data.uf].filter(Boolean).join(' — '))}`,
    `DESCRIPTION:${textoCalendario(descricao)}`, `URL:${textoCalendario(link.href)}`,
    `STATUS:${data.cancelado ? 'CANCELLED' : data.confirmado ? 'CONFIRMED' : 'TENTATIVE'}`,
    'TRANSP:TRANSPARENT', 'END:VEVENT',
  ];
}

/** Um encontro, um arquivo: para quem prefere adicionar evento por evento. */
export function calendarioEncontro(encontro: Encontro, endereco: string, agora = new Date()): string {
  const linhas = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Casal na Estrada//Agenda//PT-BR', 'CALSCALE:GREGORIAN',
    ...linhasEvento(encontro, endereco, agora),
    'END:VCALENDAR',
  ];
  return linhas.map(dobrarLinhaCalendario).join('\r\n') + '\r\n';
}

/**
 * A agenda inteira num arquivo só: o calendário assina uma vez e os próximos
 * encontros aparecem sozinhos (Google Agenda: Adicionar agenda → Pela URL).
 */
export function calendarioAgenda(encontros: Encontro[], pagina: string, agora = new Date()): string {
  const base = new URL(pagina);
  const linhas = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Casal na Estrada//Agenda//PT-BR', 'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Casal na Estrada — Encontros',
  ];
  for (const encontro of encontros) {
    const endereco = new URL(`#encontro-${encodeURIComponent(encontro.id)}`, base).href;
    linhas.push(...linhasEvento(encontro, endereco, agora));
  }
  linhas.push('END:VCALENDAR');
  return linhas.map(dobrarLinhaCalendario).join('\r\n') + '\r\n';
}

export function urlGoogleAgenda(encontro: Encontro, endereco: string): string {
  const { data } = encontro;
  const inicio = dia(data.inicio);
  const fim = data.fim && data.fim >= data.inicio ? data.fim : data.inicio;
  const hora = data.horaInicio && /^([01]\d|2[0-3]):[0-5]\d$/.test(data.horaInicio) ? data.horaInicio : undefined;
  const horaFim = data.horaFim && /^([01]\d|2[0-3]):[0-5]\d$/.test(data.horaFim) ? data.horaFim : undefined;
  const instante = (d: Date, h: string) => new Date(`${dia(d).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')}T${h}:00-03:00`);
  const inicioComHora = instante(data.inicio, hora || '00:00');
  const fimComHora = horaFim ? instante(fim, horaFim) : undefined;
  const terminoValido = fimComHora && fimComHora > inicioComHora ? fimComHora : undefined;
  const link = new URL(endereco);
  if (!['https:', 'http:'].includes(link.protocol)) throw new Error('Endereço inválido para o evento');
  const descricao = [
    'Agenda do Casal na Estrada. Confira a situação e a fonte oficial antes de sair.',
    data.cancelado ? `CANCELADO: ${data.motivoCancelamento || 'O encontro não vai mais acontecer.'}` : !data.confirmado ? 'Evento a confirmar.' : '',
    terminoValido ? `Término às ${horaFim}, horário de Recife (UTC−03).${!hora ? ' Início sem horário informado; referência à meia-noite.' : ''}` : hora ? 'Horário de início em Recife (UTC−03). O horário de encerramento não foi informado.' : 'Evento sem horário informado: salvo como dia inteiro.',
    data.fim ? `Período informado: ${data.inicio.toLocaleDateString('pt-BR')} a ${fim.toLocaleDateString('pt-BR')}.` : '',
    data.observacao || '',
    'Esta entrada é uma cópia: alterações e cancelamentos não são sincronizados automaticamente.',
    link.href,
  ].filter(Boolean).join('\n\n');

  let dates: string;
  if (hora || terminoValido) {
    // Sem horário de término informado, usa 1h após o início (Google Agenda exige fim).
    const fimUtc = terminoValido ?? new Date(inicioComHora.getTime() + 60 * 60 * 1000);
    dates = `${utc(inicioComHora)}/${utc(fimUtc)}`;
  } else {
    dates = `${inicio}/${dia(seguinte(fim))}`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: data.nome,
    dates,
    details: descricao,
    location: [data.local, data.cidade, data.uf].filter(Boolean).join(' — '),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
