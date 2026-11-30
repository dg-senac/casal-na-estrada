-- Opt-in editorial. Não publica registros nem presume associações existentes.
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS viagem_ativa boolean NOT NULL DEFAULT false;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS viagem_albuns uuid[] NOT NULL DEFAULT '{}'::uuid[];
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS viagem_trofeus uuid[] NOT NULL DEFAULT '{}'::uuid[];
CREATE OR REPLACE FUNCTION painel_privado.validar_vinculos_viagem()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.viagem_ativa AND NEW.tipo NOT IN ('relato','crônica') THEN
  RAISE EXCEPTION 'Página de viagem exige relato ou crônica';
 END IF;
 IF cardinality(NEW.viagem_albuns)>100 OR cardinality(NEW.viagem_trofeus)>100 THEN
  RAISE EXCEPTION 'Máximo de 100 itens por seleção de viagem';
 END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.viagem_albuns IS NOT DISTINCT FROM OLD.viagem_albuns AND NEW.viagem_trofeus IS NOT DISTINCT FROM OLD.viagem_trofeus THEN
   RETURN NEW;
  END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM unnest(NEW.viagem_albuns) AS v(id) WHERE v.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.albuns a WHERE a.id=v.id)) THEN
  RAISE EXCEPTION 'Álbum vinculado não encontrado. Revise a seleção.';
 END IF;
 IF EXISTS(SELECT 1 FROM unnest(NEW.viagem_trofeus) AS v(id) WHERE v.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.trofeus t WHERE t.id=v.id)) THEN
  RAISE EXCEPTION 'Lembrança vinculada não encontrada. Revise a seleção.';
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION painel_privado.validar_vinculos_viagem() FROM PUBLIC,anon;
DROP TRIGGER IF EXISTS validar_vinculos_viagem ON public.posts;
CREATE TRIGGER validar_vinculos_viagem BEFORE INSERT OR UPDATE ON public.posts
FOR EACH ROW EXECUTE FUNCTION painel_privado.validar_vinculos_viagem();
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
 'encontros',coalesce((SELECT jsonb_agg(origem_worker.campos_publicos(to_jsonb(e),ARRAY['id','nome','inicio','fim','cidade','uf','local','confirmado','observacao','publicado','cancelado','motivo_cancelamento','hora_inicio','fonte_url','conferido_em']) ORDER BY e.inicio,e.id) FROM public.encontros e WHERE e.publicado),'[]'::jsonb)
 );
 IF octet_length(resultado::text)>2097152 THEN RAISE EXCEPTION 'Conteudo publicado excede limite'; END IF;
 RETURN resultado;
END;
$$;

NOTIFY pgrst,'reload schema';
