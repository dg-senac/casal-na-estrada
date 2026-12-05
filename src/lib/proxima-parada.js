/** Recebe instantes absolutos já calculados pela regra de horários da agenda. */
export function escolherProximaParada(encontros, agora = Date.now()) {
  return encontros
    .filter(e => e.presenca === true && e.confirmado === true && !e.cancelado
      && Number.isFinite(e.inicio) && Number.isFinite(e.fim) && e.fim > agora)
    .sort((a, b) => a.inicio - b.inicio || String(a.id).localeCompare(String(b.id)))[0];
}
