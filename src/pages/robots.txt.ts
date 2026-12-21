/**
 * Robots do site.
 *
 * Deixa os buscadores entrarem em tudo (menos no painel) e aponta o sitemap
 * no endereço certo — inclusive quando o site é publicado em subcaminho.
 */
import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site, url: requisicao }) => {
  const origem = site ?? requisicao.origin;
  const base = import.meta.env.BASE_URL || '/';
  const sitemap = new URL('sitemap-index.xml', new URL(base, origem)).href;
  const corpo = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    '',
    `Sitemap: ${sitemap}`,
    '',
  ].join('\n');
  return new Response(corpo, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
