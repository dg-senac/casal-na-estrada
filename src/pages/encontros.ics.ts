/**
 * Feed da agenda inteira: um arquivo .ics com todos os encontros.
 *
 * Diferente de /encontros/[id].ics (um evento por arquivo), este serve para
 * ASSINAR no calendário — Google Agenda → Adicionar agenda → Pela URL.
 */
import type { APIRoute } from 'astro';
import { carregarEncontros } from '../lib/dados';
import { calendarioAgenda } from '../lib/calendario-encontros';
import { url } from '../lib/url';

export const GET: APIRoute = async ({ site, url: requisicao }) => {
  const encontros = await carregarEncontros();
  const pagina = new URL(url('/encontros/'), site ?? requisicao.origin).href;
  return new Response(calendarioAgenda(encontros, pagina), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
  });
};
