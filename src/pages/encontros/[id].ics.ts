import type { APIRoute } from 'astro';
import { carregarEncontros, type Encontro } from '../../lib/dados';
import { calendarioEncontro } from '../../lib/calendario-encontros';
import { url } from '../../lib/url';
export async function getStaticPaths() {
  return (await carregarEncontros()).map(encontro => ({ params: { id: encontro.id }, props: { encontro } }));
}
export const GET: APIRoute = ({ props, site, url: requisicao }) => {
  const encontro = props.encontro as Encontro;
  const endereco = new URL(`${url('/encontros/')}#encontro-${encodeURIComponent(encontro.id)}`, site ?? requisicao.origin).href;
  return new Response(calendarioEncontro(encontro, endereco), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
  });
};
