-- Presença explícita e independente da confirmação da data. Sem opt-in automático.
ALTER TABLE public.encontros ADD COLUMN IF NOT EXISTS presenca_casal boolean NOT NULL DEFAULT false;
DO $$ DECLARE definicao text; BEGIN
 SELECT pg_get_functiondef('origem_worker.conteudo_publicado()'::regprocedure) INTO definicao;
 IF position('''presenca_casal''' in definicao)=0 THEN
  IF position('''hora_inicio'',''hora_fim''' in definicao)=0 THEN
   RAISE EXCEPTION 'Formato inesperado do canal publicado: aplicar migração de horário de término antes';
  END IF;
  EXECUTE replace(definicao,'''hora_inicio'',''hora_fim''','''presenca_casal'',''hora_inicio'',''hora_fim''');
 END IF;
END $$;
NOTIFY pgrst,'reload schema';
