-- Arte do encontro: flyer oficial enviado e recortado no painel.
-- A URL aponta para a função foto-publicada (mesmo cano das capas),
-- que serve o arquivo do bucket midia-rascunhos sem expor o bucket.
alter table public.encontros add column if not exists arte text;

alter table public.encontros drop constraint if exists encontros_arte_check;
alter table public.encontros add constraint encontros_arte_check
  check (arte is null or arte ~ '^https://');
