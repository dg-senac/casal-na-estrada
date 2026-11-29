import type { Post, Album, Trofeu } from './dados';

export const normalizar = (valor = '') => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Afinidade editorial, sem confundir publicações distintas com a mesma viagem. */
export function historiasRelacionadas(atual: Post, posts: Post[], limite = 3): Post[] {
  const pontos = (p: Post) =>
    (normalizar(atual.data.local) && normalizar(atual.data.local) === normalizar(p.data.local) && normalizar(atual.data.uf) === normalizar(p.data.uf) ? 8 : 0) +
    p.data.tags.filter(t => atual.data.tags.some(a => normalizar(a) === normalizar(t))).length * 3 +
    (p.data.tipo === atual.data.tipo ? 1 : 0);
  return posts.filter(p => p.id !== atual.id && !p.data.rascunho)
    .sort((a, b) => pontos(b) - pontos(a) || b.data.data.valueOf() - a.data.data.valueOf() || a.id.localeCompare(b.id))
    .slice(0, limite);
}

/** Vínculos explícitos: nunca presumir que duas viagens na mesma cidade são a mesma. */
export type VinculoViagem = { post: string; albuns: string[]; trofeus: string[] };
export function montarViagens(posts: Post[], albuns: Album[], trofeus: Trofeu[], vinculos: VinculoViagem[]) {
  return posts.filter(p => !p.data.rascunho && ['relato', 'crônica'].includes(p.data.tipo)).map(post => {
    const v = vinculos.find(v => v.post === post.id);
    return { post, albuns: albuns.filter(a => !a.data.rascunho && v?.albuns.includes(a.id)),
      trofeus: trofeus.filter(t => !t.data.rascunho && v?.trofeus.includes(t.id)) };
  });
}
