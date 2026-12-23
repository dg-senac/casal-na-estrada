import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
try {
 // A autorização de publicação usa o dia de Recife, inclusive entre 00h e 03h UTC.
 await db.exec(`set timezone='America/Recife';
 create role anon;create role authenticated;create role service_role;create schema storage;
 create table storage.buckets(id text primary key,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 insert into storage.buckets values ('midia-rascunhos',false,10485760,array['image/jpeg']);
 create table storage.objects(bucket_id text,name text);alter table storage.objects enable row level security;
 create function public.e_administrador() returns boolean language sql stable as $$select current_setting('test.admin',true)='aal2'$$;
 create policy rascunhos_envia on storage.objects for insert to authenticated with check(false);
 grant usage on schema storage to authenticated;grant insert on storage.objects to authenticated;
 `);
 await db.exec(readFileSync('experiments/emergencia/esquema-colunas-observado.sql','utf8').replace('create schema restauracao;','').replaceAll('restauracao.','public.'));
 await db.exec(readFileSync('experiments/origem-protegida/candidato.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/202611210007_origem_worker_conteudo_publicado.sql','utf8'));
 const migracao=readFileSync('supabase/migrations/202611300001_video_mp4_privado.sql','utf8');await db.exec(migracao);await db.exec(migracao);
 await db.exec(readFileSync('supabase/migrations/202612230002_foto_publicada_arte.sql','utf8'));
 const caminho='v1/12345678-1234-1234-1234-123456789abc.mp4';const url='https://pjglrlullnchqazxpvyn.supabase.co/functions/v1/foto-publicada/'+caminho;
 const publicada=async()=> (await db.query('select origem_worker.foto_publicada($1,$2) ok',['midia-rascunhos',caminho])).rows[0].ok;
 await db.query("insert into posts(slug,titulo,resumo,data,publicado,video_arquivo) values('teste','Teste','',current_date,false,$1)",[url]);assert.equal(await publicada(),false);
 await db.exec('update posts set publicado=true,data=current_date+2');assert.equal(await publicada(),false);
 await db.exec('update posts set data=current_date');assert.equal(await publicada(),true);
 const conteudo=(await db.query('select origem_worker.conteudo_publicado() c')).rows[0].c;assert.equal(conteudo.posts[0].video_arquivo,url);
 await db.exec('delete from posts');const album=(await db.query("insert into albuns(slug,titulo,publicado) values('teste','Teste',false) returning id")).rows[0].id;
 await db.query('insert into album_videos(album_id,titulo,arquivo) values($1,$2,$3)',[album,'Teste',url]);assert.equal(await publicada(),false);await db.exec('update albuns set publicado=true');assert.equal(await publicada(),true);
 await db.exec("select set_config('test.admin','aal2',false)");
 await db.query('select salvar_videos_album($1,$2::jsonb)',[album,JSON.stringify([{titulo:'Novo',arquivo:url}])]);assert.equal((await db.query('select titulo from album_videos')).rows[0].titulo,'Novo');
 await assert.rejects(db.query('select salvar_videos_album($1,$2::jsonb)',[album,JSON.stringify([{titulo:'Sem arquivo'}])]));assert.equal((await db.query('select titulo from album_videos')).rows[0].titulo,'Novo','Falha não apaga vídeos anteriores');
 await db.exec("select set_config('test.admin','aal1',false);set role authenticated");await assert.rejects(db.query('select salvar_videos_album($1,$2::jsonb)',[album,'[]']));
 await assert.rejects(db.query('insert into storage.objects values($1,$2)',['midia-rascunhos',caminho]));
 await db.exec("reset role;select set_config('test.admin','aal2',false);set role authenticated");await db.query('insert into storage.objects values($1,$2)',['midia-rascunhos',caminho]);
 await db.exec('reset role;set role anon');await assert.rejects(db.query('select origem_worker.foto_publicada($1,$2)',['midia-rascunhos',caminho]));await assert.rejects(db.query('select salvar_videos_album($1,$2::jsonb)',[album,'[]']));
 await db.exec('reset role');const bucket=(await db.query("select * from storage.buckets")).rows[0];assert.equal(bucket.public,false);assert.equal(bucket.file_size_limit,20971520);assert.ok(bucket.allowed_mime_types.includes('video/mp4'));
 // Arte do encontro: vale como foto publicada somente com o encontro publicado.
 const arte='v1/12345678-1234-1234-1234-123456789abc.webp';
 const arteUrl='https://pjglrlullnchqazxpvyn.supabase.co/functions/v1/foto-publicada/'+arte;
 const artePublicada=async()=> (await db.query('select origem_worker.foto_publicada($1,$2) ok',['midia-rascunhos',arte])).rows[0].ok;
 await db.query("insert into encontros(nome,inicio,cidade,uf,publicado,arte) values('Teste','2026-12-01','Recife','PE',true,$1)",[arteUrl]);
 assert.equal(await artePublicada(),true);
 await db.exec('update encontros set publicado=false');assert.equal(await artePublicada(),false);
 await db.exec('update encontros set publicado=true,arte=null');assert.equal(await artePublicada(),false);
 console.log('MP4/SQL: migração idempotente, Storage privado/AAL2, rascunho/futuro negados, diário/álbum publicado, allowlist, salvamento transacional e arte do encontro aprovados.');
}finally{await db.close();}
