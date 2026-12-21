// Push — inscrever/remover aparelhos nos avisos do site (PWA).
//
// Chamada pública (verify_jwt desligado), mas só a partir dos endereços do
// site (header Origin). Não lê segredo nenhum: só grava a assinatura.
const COR = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const ORIGENS = new Set([
  'https://casalnaestrada.com.br',
  'https://www.casalnaestrada.com.br',
  'https://casal-na-estrada.douglasmarista02.workers.dev',
  'http://localhost:4321',
]);

const json = (dados, status = 200) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { ...COR, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: COR });
  if (req.method !== 'POST') return json({ erro: 'Método não permitido.' }, 405);

  const origem = (req.headers.get('origin') ?? '').replace(/\/$/, '');
  if (!ORIGENS.has(origem)) return json({ erro: 'Origem não permitida.' }, 403);

  let corpo;
  try {
    corpo = await req.json();
  } catch {
    return json({ erro: 'Corpo inválido.' }, 400);
  }

  const { acao, endpoint, keys } = corpo ?? {};
  if (!endpoint || typeof endpoint !== 'string' || endpoint.length > 2048) {
    return json({ erro: 'Assinatura inválida.' }, 400);
  }

  const base = Deno.env.get('SUPABASE_URL')?.replace(/\/$/, '');
  const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!base || !chave) return json({ erro: 'Serviço não configurado.' }, 503);

  const api = (caminho, opcoes = {}) =>
    fetch(`${base}/rest/v1/${caminho}`, {
      ...opcoes,
      headers: {
        apikey: chave,
        Authorization: `Bearer ${chave}`,
        'Content-Type': 'application/json',
        ...opcoes.headers,
      },
    });

  if (acao === 'remover') {
    await api(`push_assinaturas?endpoint=eq.${encodeURIComponent(endpoint)}`, {
      method: 'DELETE',
    });
    return json({ ok: true });
  }

  if (acao !== 'inscrever') return json({ erro: 'Ação desconhecida.' }, 400);
  if (!keys?.p256dh || !keys?.auth) return json({ erro: 'Chaves da assinatura faltando.' }, 400);

  // return=minimal devolve corpo vazio — checar resp.ok em vez de .json().
  const resp = await api('push_assinaturas', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      endpoint,
      p256dh: String(keys.p256dh),
      auth: String(keys.auth),
      falhas: 0,
      ultimo_erro: null,
    }),
  });
  if (!resp.ok) {
    const detalhe = (await resp.text()).slice(0, 300);
    return json({ erro: 'Não consegui guardar a assinatura.', detalhe }, 500);
  }
  return json({ ok: true });
});
