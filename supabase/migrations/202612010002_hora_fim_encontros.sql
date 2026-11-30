-- Opcional: não altera datas nem horários dos encontros existentes.
ALTER TABLE public.encontros ADD COLUMN IF NOT EXISTS hora_fim text;
ALTER TABLE public.encontros DROP CONSTRAINT IF EXISTS encontros_hora_fim_valida;
ALTER TABLE public.encontros ADD CONSTRAINT encontros_hora_fim_valida CHECK (
 hora_fim IS NULL OR hora_fim ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
);
ALTER TABLE public.encontros DROP CONSTRAINT IF EXISTS encontros_termino_depois_inicio;
ALTER TABLE public.encontros ADD CONSTRAINT encontros_termino_depois_inicio CHECK (
 hora_fim IS NULL OR (coalesce(fim,inicio) + hora_fim::time) > (inicio + coalesce(hora_inicio,'00:00')::time)
);
CREATE OR REPLACE FUNCTION origem_worker.conteudo_publicado()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE resultado jsonb;
BEGIN
 resultado:=jsonb_build_object(
 'versao',1,
 'posts',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(p),ARRAY['id','slug','titulo','data','local','uf','resumo','tipo','distancia','tags','destaque','publicado','capa_url','capa_alt','capa_foco','capa_mini','corpo','video_youtube','video_arquivo','destinos_mapa','ficha_rota','viagem_ativa','viagem_albuns','viagem_trofeus'])||jsonb_build_object(
 'viagem_albuns',coalesce((SELECT jsonb_agg(a.id) FROM public.albuns a WHERE a.publicado AND a.id=ANY(p.viagem_albuns)),'[]'::jsonb),
 'viagem_trofeus',coalesce((SELECT jsonb_agg(t.id) FROM public.trofeus t WHERE t.publicado AND t.id=ANY(p.viagem_trofeus)),'[]'::jsonb)
 ) ORDER BY p.data DESC,p.id)
 FROM public.posts p WHERE p.publicado AND p.data<=(now() AT TIME ZONE 'America/Recife')::date),'[]'::jsonb),
 'albuns',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(a),ARRAY['id','slug','titulo','data','local','descricao','capa_url','capa_alt','capa_foco','capa_mini','ordem','publicado'])||jsonb_build_object(
 'album_fotos',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(f),ARRAY['id','url','legenda','vertical','ordem']) ORDER BY f.ordem,f.id) FROM public.album_fotos f WHERE f.album_id=a.id),'[]'::jsonb),
 'album_videos',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(v),ARRAY['id','titulo','youtube','arquivo','credito','ordem']) ORDER BY v.ordem,v.id) FROM public.album_videos v WHERE v.album_id=a.id),'[]'::jsonb)
 ) ORDER BY a.ordem,a.id) FROM public.albuns a WHERE a.publicado),'[]'::jsonb),
 'trofeus',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(t),ARRAY['id','slug','evento','ano','data','categoria','cidade','colocacao','nivel','tipo','edicao','historia','nota','foto_url','foto_alt','foto_foco','foto_mini','destaque','publicado','destinos_mapa'])||jsonb_build_object(
 'trofeu_fotos',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(f),ARRAY['id','url','legenda','ordem']) ORDER BY f.ordem,f.id) FROM public.trofeu_fotos f WHERE f.trofeu_id=t.id),'[]'::jsonb)
 ) ORDER BY t.id) FROM public.trofeus t WHERE t.publicado),'[]'::jsonb),
 'encontros',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(e),ARRAY['id','nome','inicio','fim','cidade','uf','local','confirmado','observacao','publicado','cancelado','motivo_cancelamento','hora_inicio','hora_fim','fonte_url','conferido_em']) ORDER BY e.inicio,e.id) FROM public.encontros e WHERE e.publicado),'[]'::jsonb)
 );
 IF octet_length(resultado::text)>2097152 THEN RAISE EXCEPTION 'Conteudo publicado excede limite'; END IF;
 RETURN resultado;
END;
$$;

NOTIFY pgrst,'reload schema';
