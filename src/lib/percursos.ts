export type Percurso = {
  id: string; titulo: string; descricao: string; revisadoEm: string;
  privacidadeRevisada: true; post?: string;
  trechos: [number, number][][];
  paradas: { nome: string; coordenadas: [number, number] }[];
};
/** Somente trajetos revisados explicitamente; nunca gera linhas entre cidades. */
export function validarPercursos(valor: unknown): Percurso[] {
  if (!Array.isArray(valor) || valor.length > 100) throw new Error('Informe uma lista com no máximo 100 percursos.');
  const ids = new Set<string>();
  const texto = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
  const ponto = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(n=>typeof n==='number'&&Number.isFinite(n)) && Math.abs(v[0])<=90 && Math.abs(v[1])<=180;
  return valor.map(v => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Percurso inválido.');
    const r = v as Record<string, unknown>;
    if(typeof r.id!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.id)||r.id.length>100||ids.has(r.id))throw new Error('Identificador inválido ou repetido.');
    ids.add(r.id);
    if(!texto(r.titulo,160)||!texto(r.descricao,2000))throw new Error('Título e descrição são obrigatórios.');
    if(r.privacidadeRevisada!==true)throw new Error('Revise e remova endereço de casa e pontos privados antes de publicar.');
    if(typeof r.revisadoEm!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.revisadoEm)||!Number.isFinite(Date.parse(r.revisadoEm))||new Date(r.revisadoEm).toISOString().slice(0,10)!==r.revisadoEm)throw new Error('Data de revisão inválida.');
    if(r.post!==undefined && (typeof r.post!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.post)))throw new Error('Slug do relato inválido.');
    if(!Array.isArray(r.trechos)||!r.trechos.length||r.trechos.length>100)throw new Error('Informe os trechos registrados.');
    let total=0;
    for(const trecho of r.trechos){if(!Array.isArray(trecho)||trecho.length<2||!trecho.every(ponto))throw new Error('Cada trecho precisa de pelo menos dois pontos válidos [latitude, longitude].');total+=trecho.length;}
    if(total>10000)throw new Error('Máximo de 10 mil pontos por percurso.');
    if(!Array.isArray(r.paradas)||r.paradas.length>100||r.paradas.some(p=>!p||!texto(p.nome,160)||!ponto(p.coordenadas)))throw new Error('Paradas inválidas.');
    return {id:r.id,titulo:r.titulo as string,descricao:r.descricao as string,revisadoEm:r.revisadoEm,privacidadeRevisada:true,
      ...(r.post ? {post:r.post as string}:{}),trechos:(r.trechos as [number,number][][]).map(t=>t.map(p=>[...p] as [number,number])),
      paradas:r.paradas.map(p=>({nome:p.nome,coordenadas:[...p.coordenadas] as [number,number]}))};
  });
}
