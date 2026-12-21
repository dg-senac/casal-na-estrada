-- Avisos push (PWA): assinaturas dos aparelhos e configuração VAPID.
--
-- Idempotente: pode rodar de novo sem quebrar. A chave privada VAPID NÃO
-- mora aqui (não pode ir pro repositório): ela é gravada em push_config
-- direto no banco, legível só pelo service role (nenhuma policy de leitura
-- para anon/authenticated).

create table if not exists public.push_assinaturas (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  falhas integer not null default 0,
  ultimo_erro text,
  criado_em timestamptz not null default now()
);

alter table public.push_assinaturas enable row level security;

-- Qualquer visitante pode se inscrever; só o service role lê (função de envio).
do $$
begin
  create policy push_assinaturas_ins
    on public.push_assinaturas
    for insert
    to anon
    with check (true);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create policy push_assinaturas_delete
    on public.push_assinaturas
    for delete
    to anon
    using (true);
exception
  when duplicate_object then null;
end $$;

create table if not exists public.push_config (
  chave text primary key,
  valor text not null
);

alter table public.push_config enable row level security;
-- Sem policy de leitura: só o service role acessa (aqui ficam segredos).

notify pgrst, 'reload schema';
