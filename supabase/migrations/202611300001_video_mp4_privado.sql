-- Aditiva: nenhum conteúdo ou objeto existente é removido ou publicado.
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS video_arquivo text;
UPDATE storage.buckets SET file_size_limit=20971520,
 allowed_mime_types=ARRAY['image/jpeg','image/webp','video/mp4']
 WHERE id='midia-rascunhos' AND public=false;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='midia-rascunhos' AND NOT public) THEN
 RAISE EXCEPTION 'Bucket privado de mídia não configurado'; END IF;
END $$;
ALTER POLICY rascunhos_envia ON storage.objects WITH CHECK (
 bucket_id='midia-rascunhos' AND name ~ '^v1/[a-f0-9-]{36}\.(webp|jpg|mp4)$'
 AND (SELECT public.e_administrador())
);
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
  ) refs
  WHERE refs.url=CASE WHEN bucket='midia-rascunhos'
   THEN 'https://pjglrlullnchqazxpvyn.supabase.co/functions/v1/foto-publicada/'||caminho
   ELSE 'https://pjglrlullnchqazxpvyn.supabase.co/storage/v1/object/public/midia/'||caminho END
 );
$$;
CREATE OR REPLACE FUNCTION origem_worker.conteudo_publicado()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE resultado jsonb;
BEGIN
 resultado:=jsonb_build_object(
 'versao',1,
 'posts',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(p),ARRAY['id','slug','titulo','data','local','uf','resumo','tipo','distancia','tags','destaque','publicado','capa_url','capa_alt','capa_foco','capa_mini','corpo','video_youtube','video_arquivo','destinos_mapa','ficha_rota']) ORDER BY p.data DESC,p.id)
 FROM public.posts p WHERE p.publicado AND p.data<=(now() AT TIME ZONE 'America/Recife')::date),'[]'::jsonb),
 'albuns',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(a),ARRAY['id','slug','titulo','data','local','descricao','capa_url','capa_alt','capa_foco','capa_mini','ordem','publicado'])||jsonb_build_object(
 'album_fotos',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(f),ARRAY['id','url','legenda','vertical','ordem']) ORDER BY f.ordem,f.id) FROM public.album_fotos f WHERE f.album_id=a.id),'[]'::jsonb),
 'album_videos',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(v),ARRAY['id','titulo','youtube','arquivo','credito','ordem']) ORDER BY v.ordem,v.id) FROM public.album_videos v WHERE v.album_id=a.id),'[]'::jsonb)
 ) ORDER BY a.ordem,a.id) FROM public.albuns a WHERE a.publicado),'[]'::jsonb),
 'trofeus',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(t),ARRAY['id','slug','evento','ano','data','categoria','cidade','colocacao','nivel','tipo','edicao','historia','nota','foto_url','foto_alt','foto_foco','foto_mini','destaque','publicado','destinos_mapa'])||jsonb_build_object(
 'trofeu_fotos',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(f),ARRAY['id','url','legenda','ordem']) ORDER BY f.ordem,f.id) FROM public.trofeu_fotos f WHERE f.trofeu_id=t.id),'[]'::jsonb)
 ) ORDER BY t.id) FROM public.trofeus t WHERE t.publicado),'[]'::jsonb),
 'encontros',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(e),ARRAY['id','nome','inicio','fim','cidade','uf','local','confirmado','observacao','publicado','cancelado','motivo_cancelamento','hora_inicio','fonte_url','conferido_em']) ORDER BY e.inicio,e.id) FROM public.encontros e WHERE e.publicado),'[]'::jsonb)
 );
 IF octet_length(resultado::text)>2097152 THEN RAISE EXCEPTION 'Conteudo publicado excede limite'; END IF;
 RETURN resultado;
END;
$$;

CREATE OR REPLACE FUNCTION public.salvar_videos_album(alvo uuid, videos jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE item jsonb; pos integer:=0;
BEGIN
 IF NOT public.e_administrador() THEN RAISE EXCEPTION 'Não autorizado'; END IF;
 IF jsonb_typeof(videos) IS DISTINCT FROM 'array' OR jsonb_array_length(videos)>200 THEN RAISE EXCEPTION 'Lista inválida'; END IF;
 PERFORM 1 FROM public.albuns WHERE id=alvo FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Álbum não encontrado'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(videos) LOOP
  IF coalesce(trim(item->>'titulo'),'')='' OR (coalesce(item->>'arquivo','')='' AND coalesce(item->>'youtube','')='') THEN RAISE EXCEPTION 'Informe título e arquivo do vídeo'; END IF;
 END LOOP;
 DELETE FROM public.album_videos WHERE album_id=alvo;
 FOR item IN SELECT value FROM jsonb_array_elements(videos) LOOP
  pos:=pos+1;
  INSERT INTO public.album_videos(album_id,titulo,youtube,arquivo,credito,ordem)
  VALUES(alvo,item->>'titulo',nullif(item->>'youtube',''),nullif(item->>'arquivo',''),nullif(item->>'credito',''),pos);
 END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.salvar_videos_album(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.salvar_videos_album(uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
