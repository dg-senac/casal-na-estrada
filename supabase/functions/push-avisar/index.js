// Push — avisar: envia notificação pra todos os aparelhos inscritos.
//
// Chamada só do painel autenticado (verify_jwt ligado): quem publica avisa.
// A chave privada VAPID mora em push_config (service role só).
import webpush from 'npm:web-push@3';

const COR = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (dados, status = 200) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { ...COR, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  try {
  if (req.method === 'OPTIONS') return new Response(null, { headers: COR });
  if (req.method !== 'POST') return json({ erro: 'Método não permitido.' }, 405);

  let corpo;
  try {
    corpo = await req.json();
  } catch {
    return json({ erro: 'Corpo inválido.' }, 400);
  }

  const titulo = String(corpo?.titulo ?? '').slice(0, 160);
  const texto = String(corpo?.corpo ?? '').slice(0, 400);
  const url = String(corpo?.url ?? '/').slice(0, 512);
  if (!titulo) return json({ erro: 'Título obrigatório.' }, 400);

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

  const cfgResp = await api('push_config?chave=eq.vapid&select=valor');
  const cfgLinha = (await cfgResp.json())?.[0]?.valor;
  if (!cfgLinha) return json({ erro: 'VAPID não configurado.' }, 503);
  let cfg;
  try {
    cfg = JSON.parse(cfgLinha);
  } catch {
    return json({ erro: 'VAPID corrompido.' }, 503);
  }
  webpush.setVapidDetails(cfg.contato, cfg.publica, cfg.privada);

  const subs = await (await api('push_assinaturas?select=id,endpoint,p256dh,auth,falhas')).json();
  const payload = JSON.stringify({ titulo, corpo: texto, url });

  let enviadas = 0;
  let mortas = 0;
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload
        );
        enviadas += 1;
      } catch (erro) {
        const codigo = erro?.statusCode;
        if (codigo === 404 || codigo === 410) {
          mortas += 1;
          await api(`push_assinaturas?id=eq.${s.id}`, { method: 'DELETE' });
        } else {
          await api(`push_assinaturas?id=eq.${s.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              falhas: (s.falhas ?? 0) + 1,
              ultimo_erro: String(erro?.message ?? codigo ?? 'erro'),
            }),
          });
        }
      }
    })
  );

  return json({ enviadas, mortas, total: (subs ?? []).length });
  } catch (e) {
    return json({ erro: String(e?.message ?? e), detalhe: String(e?.stack ?? '').slice(0, 600) }, 500);
  }
});
