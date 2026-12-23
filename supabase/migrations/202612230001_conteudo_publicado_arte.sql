-- A arte do encontro entra no conteúdo publicado.
-- Sem ela na allowlist, mudanças de arte não alteram o hash do conteúdo e o
-- agendamento/`Publicar agora` não detecta que há coisa nova para publicar.
DO $$ DECLARE definicao text; BEGIN
 SELECT pg_get_functiondef('origem_worker.conteudo_publicado()'::regprocedure) INTO definicao;
 IF position('''arte''' in definicao)=0 THEN
  IF position('''conferido_em''' in definicao)=0 THEN
   RAISE EXCEPTION 'Formato inesperado do canal publicado: aplicar migração de encontros antes';
  END IF;
  EXECUTE replace(definicao,'''conferido_em''','''conferido_em'',''arte''');
 END IF;
END $$;
NOTIFY pgrst,'reload schema';
