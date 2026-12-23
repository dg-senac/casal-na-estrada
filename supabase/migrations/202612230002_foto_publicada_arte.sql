-- A arte do encontro precisa ser reconhecida como foto publicada: sem ela na
-- lista de referências, a edge function devolve 404 e a imagem do card/detalhe
-- não carrega no site.
ALTER TABLE public.encontros ADD COLUMN IF NOT EXISTS arte text;
CREATE OR REPLACE FUNCTION origem_worker.foto_publicada(bucket text,caminho text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT bucket IN ('midia','midia-rascunhos')
 AND length(caminho) BETWEEN 1 AND 1024
 AND caminho !~ '(^|/)\.\.?(/|$)'
 AND caminho !~ '[[:cntrl:]\\?#%]'
 AND caminho !~ '(^/|/$|//)'
 AND (bucket<>'midia-rascunhos' OR caminho ~ '^v1/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(webp|jpg|mp4)$')
 AND caminho ~* '\.(webp|jpe?g|png|mp4)$'
 AND EXISTS (
  SELECT 1 FROM (
   SELECT p.capa_url url FROM public.posts p WHERE p.publicado AND p.data <= (now() AT TIME ZONE 'America/Recife')::date
   UNION ALL SELECT p.capa_mini FROM public.posts p WHERE p.publicado AND p.data <= (now() AT TIME ZONE 'America/Recife')::date
   UNION ALL SELECT p.video_arquivo FROM public.posts p WHERE p.publicado AND p.data <= (now() AT TIME ZONE 'America/Recife')::date
   UNION ALL SELECT v.arquivo FROM public.album_videos v JOIN public.albuns a ON a.id=v.album_id WHERE a.publicado
   UNION ALL SELECT a.capa_url FROM public.albuns a WHERE a.publicado
   UNION ALL SELECT a.capa_mini FROM public.albuns a WHERE a.publicado
   UNION ALL SELECT t.foto_url FROM public.trofeus t WHERE t.publicado
   UNION ALL SELECT t.foto_mini FROM public.trofeus t WHERE t.publicado
   UNION ALL SELECT f.url FROM public.album_fotos f JOIN public.albuns a ON a.id=f.album_id WHERE a.publicado
   UNION ALL SELECT f.url FROM public.trofeu_fotos f JOIN public.trofeus t ON t.id=f.trofeu_id WHERE t.publicado
   UNION ALL SELECT e.arte FROM public.encontros e WHERE e.publicado AND e.arte IS NOT NULL
  ) refs
  WHERE refs.url=CASE WHEN bucket='midia-rascunhos'
   THEN 'https://pjglrlullnchqazxpvyn.supabase.co/functions/v1/foto-publicada/'||caminho
   ELSE 'https://pjglrlullnchqazxpvyn.supabase.co/storage/v1/object/public/midia/'||caminho END
 );
$$;
