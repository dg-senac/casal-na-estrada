import type { Post, Album, Trofeu } from './dados';

export const normalizar = (valor = '') => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Afinidade editorial, sem confundir publicações distintas com a mesma viagem. */
export function historiasRelacionadas(atual: Post, posts: Post[], limite = 3): Post[] {
  const localAtual = normalizar(atual.data.local);
  const ufAtual = normalizar(atual.data.uf);
  const tagsAtuais = new Set(atual.data.tags.map(normalizar));

  // Calcula a afinidade uma vez por candidato, não a cada comparação do sort.
  return posts.filter(p => p.id !== atual.id && !p.data.rascunho)
    .map(post => ({
      post,
      pontos: (localAtual && localAtual === normalizar(post.data.local) && ufAtual === normalizar(post.data.uf) ? 8 : 0)
        + post.data.tags.filter(tag => tagsAtuais.has(normalizar(tag))).length * 3
        + (post.data.tipo === atual.data.tipo ? 1 : 0),
    }))
    .sort((a, b) => b.pontos - a.pontos || b.post.data.data.valueOf() - a.post.data.data.valueOf() || a.post.id.localeCompare(b.post.id))
    .slice(0, limite)
    .map(({ post }) => post);
}

/** Vínculos por UUID do banco. A cidade e o título nunca criam associações. */
export function montarViagens(posts: Post[], albuns: Album[], trofeus: Trofeu[]) {
  return posts.filter(p => !p.data.rascunho && p.data.viagem?.ativa === true && ['relato', 'crônica'].includes(p.data.tipo)).map(post => {
    const v = post.data.viagem!;
    return { post, albuns: albuns.filter(a => !a.data.rascunho && a.registroId && v.albuns.includes(a.registroId)),
      trofeus: trofeus.filter(t => !t.data.rascunho && t.registroId && v.trofeus.includes(t.registroId)) };
  });
}
