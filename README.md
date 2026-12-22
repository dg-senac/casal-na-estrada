# Casal na Estrada 🏍️

Site de Cieri e Milla sobre viagens de moto, encontros, lugares visitados, fotos e a coleção de troféus do casal. Inclui painel editorial e controle protegido de emergência.

**Site:** https://casal-na-estrada.douglasmarista02.workers.dev/
**Instagram:** [@casal_naestrada2.4](https://instagram.com/casal_naestrada2.4)

O nome do Worker é `casal-na-estrada`. A troca de nome está preparada no código e precisa ser coordenada no painel Cloudflare antes de publicar esta revisão. A hospedagem anterior no GitHub Pages foi retirada; não reative seus antigos workflows.

## Tecnologias e identidade

- **Astro 7 + TypeScript e JavaScript:** geração de páginas estáticas, SEO e componentes.
- **Cloudflare Workers + Static Assets + D1:** hospedagem, manutenção, controle de operações e cópias de emergência.
- **Supabase:** PostgreSQL com RLS, Auth com segundo fator, Storage privado e Edge Functions.
- **Leaflet:** mapa; **Marked, sanitize-html e DOMPurify:** Markdown e sanitização.
- **Bodoni Moda, Barlow Condensed e Inter:** tipografia local; visual de estrada/motoclube.
- **GitHub Actions:** verificações; **Cloudflare Workers Builds:** compilação e publicação.
- **PGlite, Miniflare e JSDOM:** testes de banco, Worker e DOM com dados fictícios.

### Feito com assistência de IA

O projeto foi desenvolvido e aprimorado com assistência de inteligência artificial no código, testes, documentação e recursos visuais. Conteúdo e decisões são orientados pelos responsáveis pelo site. Há imagens ilustrativas; o uso de IA não comprova a autenticidade de cenas nem dispensa revisão humana. Não inventar histórias, datas ou premiações a partir de imagens.

## Desenvolvimento

Use **Node.js 22.23.4 ou superior** e npm.

```sh
npm ci
DADOS_FIXTURE=scripts/dados-exemplo.json npm run dev
```

O fixture contém exemplos locais, não é cópia de produção. Para compilar e testar o fluxo Cloudflare sem rede real:

```sh
npm run test:seguranca
npm run test:emergencia
npm run test:cloudflare:local
npx astro check
```

**O último comando de teste Cloudflare gera `dist/` com fixture: NÃO publicar esse diretório.** O CI não precisa de tokens ou acesso ao conteúdo real. A aparência final, segundo fator real e integrações hospedadas exigem validação no ambiente publicado; emulação não os substitui.

## Estrutura — o que não apagar

| Pasta | Uso |
| --- | --- |
| `src/` | Páginas, componentes, estilos, regras editoriais e admin. |
| `public/` | Fotos, ilustrações, fontes de mídia, favicon e manifesto. Referências também vêm do banco, portanto ausência de import não significa arquivo sem uso. |
| `cloudflare/` | Router, manutenção, mídia assinada, publicação e agendamento. |
| `supabase/` | Histórico de migrações e fontes das Edge Functions. Migrações já aplicadas não devem ser reaplicadas automaticamente. |
| `experiments/` | Apesar do nome histórico, contém módulos **usados em produção**, geradores, SQL de recuperação e modelos usados em testes. Não é uma pasta descartável. |
| `scripts/` | Build, publicador com guardas, fixtures e manifests/SQL usados nas verificações. |
| `tests/` | Regressões de segurança, conteúdo, banco e recuperação. |
| `.github/workflows/` | CI e monitoramento do endereço oficial; não publica no Pages. |

Os testes mantêm alguns SQLs/manifests históricos como casos de regressão. O Git guarda a documentação e entregas antigas removidas na limpeza. Arquivos de licença e atribuição não são lixo.

## Publicação

O projeto usa **Cloudflare Workers Builds**, ligado ao repositório. Comandos configurados:

```sh
npm run build:cloudflare:teste
node scripts/publicar-cloudflare-teste.mjs --confirmar-teste-paralelo
```

Os nomes com `teste` são históricos e permanecem por compatibilidade com o painel da Cloudflare. O build real lê somente a projeção publicada do Worker, via `CONTEUDO_BUILD_URL` fixada pelo script; gera snapshot temporário e manifesto de revisão. **Falha do canal ou manutenção interrompe o build, sem fallback para REST público.** Isso não substitui nem reabre a versão publicada.

`wrangler.jsonc` define ASSETS/D1, `keep_vars` e cron `17 * * * *`. Não usar deploy direto para contornar os guardas de fixture/manifesto. Não subir anexos de e-mail, backups ou arquivos de credencial ao Git.

### Runtime (configuração existente)

- `SUPABASE_URL` e `SUPABASE_ANON_KEY` (Publishable); aliases `PUBLIC_SUPABASE_URL`/`PUBLIC_SUPABASE_ANON_KEY` aceitos pelo router.
- `MIDIA_WORKER_HMAC`: segredo compartilhado somente com a Edge `midia-worker`.
- `CLOUDFLARE_DEPLOY_HOOK_URL`: segredo do runtime para solicitar Builds, nunca no cliente/Git/log/chat.
- `AGENDAMENTO_PUBLICACAO=1`: habilita o verificador periódico.

Não gerar outras chaves nem trocar os segredos existentes para fazer um teste. `service_role` pertence somente ao servidor Supabase, nunca ao build ou navegador. Na Cloudflare, configurações de Build e Runtime são distintas.

**Merge não muda a branch configurada no painel Cloudflare nem no Deploy Hook.** Se passar a publicar de `main`, reconfigurar ambos de forma coordenada; não apagar a branch fonte ainda conectada. Não contratar plano pago como solução automática.

## Admin, manutenção e recuperação

- **`/admin/`:** editar conteúdo, solicitar publicação e acionar **Emergência**.
- **`/controle`:** controle separado, com login administrativo e segundo fator. Permanece disponível quando o admin e o site são bloqueados. O endereço antigo `/login-teste` redireciona para cá (era o nome do protótipo antigo).
- A emergência bloqueia novas entregas pelo Worker e tenta copiar cadastros; a aba então tenta copiar fotos. **Manter a aba aberta**, guardar o ID e conferir o resultado. Em erro/timeout, não repetir cegamente: retomar com o mesmo ID no controle.
- **Reabrir site** exige confirmação no controle. Limpar a sessão da página remove memória local, não revoga outras sessões Supabase.
- Conteúdo editorial REST e leitura pública antiga de Storage foram restringidos; bucket `midia` é privado. Canais assinados verificam publicação e manutenção. Não restaurar policies públicas como atalho para uma falha de imagem.

### Limites importantes

Cópias editoriais: até 5 de 1 MiB; fotos no D1: até 3 conjuntos, 100 arquivos, 1 MiB por arquivo e 8 MiB por conjunto. O ZIP manual tem limites próprios exibidos no controle. Não há captura atômica nem restauração integral automática comprovada. Cópia no mesmo D1 não substitui backup independente; preserve downloads privados e os arquivos fixos do repositório.

Manutenção não apaga arquivos já baixados, caches de terceiros ou mídias existentes no GitHub público. Código e fotos deste repositório público não podem ser tratados como segredos. Não confundir teste do layout com uma ação que realmente bloqueia visitantes.

### Agendamento e custos

Uma verificação por hora compara conteúdo e dia Recife com o manifesto **efetivamente publicado**. Só diferença pode solicitar build, com intervalo mínimo de uma hora e até 4 tentativas automáticas por dia. Há cooldown compartilhado com publicação manual; falha não marca revisão como publicada. O dia também invalida HTML temporal, mesmo sem edição. Limite diário esgotado pode adiar atualização; publicações manuais e por push consomem cota à parte.

Consulte **Consultar agendamento automático** no controle: runtime habilitado não prova execução; verificar horário/resultado recente. Pedido ao hook não significa build Ready. A rotina pausa na manutenção. Para interromper solicitações automáticas, definir `AGENDAMENTO_PUBLICACAO=0` no Runtime e salvar/deploy. Não há autorização de contratação automática; plano Free tem limites e o saldo real não está no código.

### Reversão de permissões

`experiments/corte-producao/reabrir-origens.sql` é um recurso excepcional: **reabre acessos públicos e desfaz a contenção**. Não executar como manutenção normal. Antes de eventual retorno ao Pages, coordenar políticas, workflow e hospedagem; nenhuma reversão é automática. Nunca apagar bucket, banco ou fotos para reverter.

Para conferir backups offline, gere ferramentas descartáveis:

```sh
node scripts/gerar-conferencia-offline.mjs
node scripts/gerar-ensaio-local.mjs
```

Os HTMLs saem em `entregas/` (ignorado no Git). Não transmitem os arquivos escolhidos para a rede e não restauram produção.

## Dados e créditos

Coordenadas municipais: [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros), revisão `503e2f70bbf1b4b7ec0b1f68b09086ccc38fe861`, `csv/municipios.csv`. Licença MIT preservada em `src/data/municipios-LICENSE.txt`. Os pontos indicam sedes municipais, não coordenadas exatas de eventos ou rotas; não inventar localização para nomes ambíguos.

Fotos e histórias pertencem aos respectivos responsáveis. Preservar originais e distinguir peças/edições de troféus antes de substituir imagens. O destaque de Cieri e Milla é editorial e não declara uma vitória de competição.


## Troca do nome do Worker (implantação coordenada)

Endereço pretendido: `https://casal-na-estrada.douglasmarista02.workers.dev`.

1. Renomear o Worker existente para `casal-na-estrada` no painel, se o nome estiver disponível. Não criar/apagar Worker nem mudar o D1 por engano. Confirmar bindings, variáveis e segredos existentes preservados, sem copiar valores para chat/Git.
2. A revisão desta alteração está na branch `arena/1b4a29e7-casal-na-estrada`. O painel de Builds precisa usar a branch que contém essa revisão; o Deploy Hook também deve apontar para ela enquanto essa for a fonte ativa. Não presumir que mudar código altera configuração no painel.
3. Compilar/publicar depois da renomeação: o canal de build usa o novo host. Antes do novo endereço existir, build falhar é esperado; não habilitar fallback público. Não fazer deploy desta revisão sobre o Worker antigo antes de planejar a renomeação, pois o nome no wrangler define o destino.
4. Após Ready, conferir páginas/fotos/admin e controle `/controle`, cron e Publicar agora. Só então divulgar novo endereço. O código não implementa redirect do antigo; o funcionamento ou desaparecimento dele depende da plataforma. Histórico de backups e referências de imagens antigas continuam reconhecidos sem autorizar envio de sessão admin ao host antigo.

A manutenção não deve estar ativa na compilação. Mudança de nome não concede permissão para trocar segredos, criar banco ou contratar plano. Se o painel não oferecer renomeação, parar e avaliar a alternativa sem excluir o Worker existente.

## Opções de acessibilidade

Nas páginas públicas, o botão no rodapé abre um diálogo nativo com tamanho de texto (100–150%), alto contraste, redução de movimentos e restauração. O visual padrão, a Bodoni e as cores das fotos são preservados. Preferências são validadas e salvas apenas no `localStorage` deste navegador; sem serviços externos, cookies adicionais ou cadastro. Armazenamento bloqueado não impede o ajuste na página atual.

O diálogo aceita Escape e retorna o foco ao botão. A redução de movimento respeita também o sistema operacional e impede a reprodução automática do carrossel; os controles manuais continuam disponíveis. O mapa mantém sua alternativa em lista. Testes: `node tests/acessibilidade.mjs`. Os recursos não substituem auditoria WCAG nem validam conformidade completa; testar também teclado, zoom de 200–400% e leitor de tela em navegadores reais.

### Descoberta de conteúdo e caderno de viagens

- Diário: WhatsApp e cópia do link; histórias relacionadas priorizam cidade/UF,
  marcadores compartilhados e tipo, com recentes como desempate. Não repete a
  própria publicação e funciona mesmo com somente duas histórias.
- Álbuns e peças: botão de WhatsApp, sem SDK ou rastreador de terceiros. A agenda
  mantém seu compartilhamento individual já existente. `SITE_URL` deve ser o
  endereço público real; `SITE_BASE` continua sendo respeitado.
- Sala de troféus: filtros combináveis por ano, cidade e tipo, incluindo LEGO e
  registros sem ano/cidade; limpar restaura tudo. Sem JavaScript todas as peças
  continuam acessíveis. Contagem anunciada para leitores de tela.
- `/viagens`: somente relatos/crônicas em que o casal marcou **Criar página desta
  viagem**, respeitando a publicação e o agendamento. Exibe resumo, registros do
  passeio e link **Ler a história no Diário**, sem duplicar o corpo inteiro.
- No editor do Diário, **Página desta viagem** permite buscar e selecionar vários
  álbuns e peças por título, foto, cidade, ano e status. A busca não desfaz a
  seleção; Moto Rock e Moto Fest não são associados pelo nome ou pela cidade.
- Os vínculos são armazenados por UUID no próprio post, junto com a edição, nas
  colunas `viagem_ativa`, `viagem_albuns` e `viagem_trofeus`. Nada é inferido ou
  criado em massa. Para ativar uma página pelo painel é preciso selecionar uma
  recordação ou preencher informações de vídeo/percurso, evitando só uma cópia
  do Diário. Trocar o tipo ou desativar a página preserva as seleções.
- Seções sem conteúdo não aparecem. Álbuns e lembranças em rascunho não são
  exibidos nem têm seus identificadores expostos no canal público. Itens removidos
  aparecem como indisponíveis no editor, sem descarte silencioso; o casal pode
  desmarcá-los. Um erro de carregamento bloqueia o salvamento de uma viagem ativa.
- A seleção de álbuns mostra suas fotos e o acesso ao álbum completo com vídeos.
  Não é preciso recadastrar mídia. Desativar uma viagem mantém o Diário intacto e
  sua antiga URL de viagem redireciona para o relato, quando ainda publicado.
- Banco: `supabase/migrations/202612010001_vinculos_viagem.sql` já aplicado no
  projeto do site como `vinculos_viagem_painel`. A interface ainda depende da
  publicação desta versão. É aditiva, com opt-in desligado por padrão; mantém
  RLS e autorização do admin existentes e valida referências dentro da gravação
  do post. Conferência remota: três campos e trigger instalados, RLS ativa e
  nenhuma viagem ativada automaticamente. Os arquivos estáticos de vínculos foram substituídos pelo painel.

Validação: `npm run test:descoberta`, `npx astro check` e build com
`DADOS_FIXTURE=scripts/dados-exemplo.json npm run build` (fixture somente local,
**nunca publicar esse build**).

### Salvar encontros no calendário

A agenda oferece um download estático `.ics` por encontro não cancelado, em
`/encontros/{id}.ics`, sem JavaScript, login ou serviço externo. O visitante
confirma a importação no aplicativo de calendário. Google Agenda também permite
importar o arquivo pelo computador; a abertura direta depende do aplicativo.

- Sem hora cadastrada: evento de dia inteiro, incluindo o último dia informado
  (`DTEND` exclusivo conforme RFC 5545).
- Com hora: início convertido de Recife/UTC−03 para UTC. Não inventamos duração:
  sem hora de término cadastrada, o período de vários dias vai na descrição.
- Identificador estável por encontro; estado confirmado, provisório ou cancelado
  no arquivo. Cancelados não têm botão na agenda. Arquivos não entram no sitemap.
- É uma cópia, não uma assinatura: alterações exigem conferir a agenda e atualizar
  o calendário pessoal; lembretes seguem as configurações do próprio aplicativo.
- Validação: `npm run test:calendario`; após o build de fixture local,
  `node tests/calendario-html.mjs`. Casos de UTF-8, limites de linha, injeção,
  virada de ano, horário, vários dias e cancelamento cobertos pelos testes.

### Revisão editorial (somente administradores)

Depois de autenticar e confirmar o segundo fator, o botão **Revisão editorial**
no topo de `/admin` consulta o acervo com a sessão/RLS existente, inclusive os
rascunhos. A consulta é paginada e interrompe a exibição se a tela/sessão mudar.
O relatório aponta campos ausentes, fotos sem descrição, datas inválidas, slug
repetido, links malformados, referências Markdown internas sem registro e
fontes de encontros futuros sem conferência nos últimos 90 dias. Eventos
encerrados são informação histórica, não erro a apagar.

O relatório filtra por seção e abre o registro no editor normal. **Não altera,
remove ou publica nada automaticamente.** Links externos não são acessados:
um endereço com formato válido não é garantia de que o destino está no ar.

### Percursos revisados

`/percursos` e o bloco correspondente em `/viagens/{slug}` usam
`src/data/percursos.json`. A lista inicia vazia: não existe arquivo GPS ou traçado
revisado fornecido pelo casal para cadastrar com segurança. O mapa de cidades
visitadas continua independente e não é convertido em trajetos presumidos.

Cada registro precisa de:
- `id` (slug único), `titulo`, `descricao`, `revisadoEm` (`AAAA-MM-DD`);
- `privacidadeRevisada: true`, somente após remover pontos privados/início em casa;
- `trechos`: lista de linhas, cada uma com pelo menos dois pares numéricos
  `[latitude, longitude]`; segmentos descontínuos permanecem separados;
- `paradas`: lista de `{ nome, coordenadas: [latitude, longitude] }`;
- `post` opcional: slug de uma crônica/relato publicado para a página da viagem.

O build rejeita dados inválidos, coordenadas fora dos limites, IDs repetidos ou
revisão ausente. Se vinculado a uma publicação fora do ar, o percurso não entra
na página pública. O mapa usa Leaflet/OpenStreetMap, com seleção por viagem,
paradas, descrições acessíveis e fallback textual. É registro histórico, não
roteador ou navegação em tempo real. Não há cobrança de API nova nem alterações
nas tabelas do banco. Cadastros/revisões ocorrem nesse arquivo versionado; não há
editor de percursos ou importador GPX no admin nesta etapa.

Testes adicionais: `npm run test:editorial`.

### Vídeos MP4 enviados pelo painel

Diário: campo **Vídeo MP4**; galeria: **Adicionar vídeo**, preencher título e
selecionar o arquivo. Limite desta implementação: **20 MB por vídeo**, sem
compressão/transcodificação automática. Recomenda-se MP4 com H.264/AAC para
compatibilidade entre celulares. A extensão e a assinatura do contêiner são
conferidas; isso não garante que todo codec contido em um MP4 seja reproduzível.
O botão de salvar exige término do upload. Falhas mantêm a referência anterior.

O arquivo é enviado ao bucket **privado** `midia-rascunhos`, com UUID novo e
sem sobrescrita. O campo guarda referência estável sem tokens, não `blob:`.
A prévia é carregada sob demanda via download autenticado; URLs blob são
revogadas ao sair. Remover no formulário desvincula ao salvar, não apaga o objeto
original. Galeria salva a lista de vídeos em uma transação, preservando a lista
anterior em caso de erro. Uploads ainda não salvos podem deixar objetos órfãos
privados; não há rotina automática destrutiva de limpeza.

Player HTML5 com controles, sem autoplay. MP4 tem prioridade sobre YouTube;
links legados permanecem compatíveis, não são removidos. O canal assinado e a
checagem no banco liberam somente referências de registros publicados (e diário
não futuro). O Worker continua verificando manutenção antes/depois da leitura,
sem cache público; suporta intervalos HTTP `Range` para o player. Nesta etapa a
origem é lida inteira por requisição, limitada a 20 MB, mesmo para intervalos:
não é uma solução para vídeos longos ou streaming adaptativo.

**Ativação em produção, nesta ordem:**
1. Aplicar `supabase/migrations/202611300001_video_mp4_privado.sql` (aditiva,
   testada localmente; não publica nem altera registros editoriais existentes).
2. Atualizar a Edge `midia-worker` com o arquivo versionado, mantendo o HMAC e
   `verify_jwt=false` do protocolo servidor-servidor existente. Nunca trocar
   pelo endpoint de fotos anônimo ou liberar o bucket publicamente.
3. Publicar código do site/Worker pelo fluxo normal com conteúdo real. Não usar
   o build com fixture. A reescrita Cloudflare existente cobre as URLs `.mp4`.

Ativação remota posterior ao PR #55: a migração `video_mp4_privado` foi aplicada
no projeto `pjglrlullnchqazxpvyn`, e a Edge `midia-worker` foi atualizada para a
versão 4, ACTIVE, mantendo `verify_jwt=false` e a autenticação HMAC existente.
A consulta de conferência confirmou bucket privado, MIME `video/mp4`, limite de
20 MiB, coluna `posts.video_arquivo`, RPC transacional e ausência de permissão
anônima para salvar vídeos ou chamar a autorização interna de mídia. Nenhum
registro editorial ou objeto existente foi alterado. O envio real pelo navegador
e a reprodução pública ainda precisam de confirmação; não foi realizado deploy
manual do site/Worker nesta ativação.

Testes locais da implementação: `npm run test:video` em Node >=22.23.4 (upload,
SQL/RLS, origem HMAC, Range e HTML gerado). Nenhum vídeo real é incluído no
repositório ou enviado durante os testes.

### Identidade tipográfica e tema claro/escuro

Páginas públicas usam Bebas Neue nos títulos e Barlow no corpo; navegação mantém
Barlow Condensed. Fontes são hospedadas no próprio build, sem Google Fonts ou
serviço externo. A fonte de títulos é uma família existente licenciada, não uma
fonte exclusiva. O admin mantém a tipografia e a paleta anteriores.

O botão de tema fica na faixa do topo, disponível no celular e no desktop. O
padrão é escuro; a escolha clara/escura é salva em `casal-tema-v1`, aplicada antes
da pintura pelo script local `tema-inicial.js` e sincronizada entre abas. Sem
armazenamento a troca funciona na página atual. Sem JavaScript o botão não é
mostrado e o site mantém o tema escuro. Alto contraste da acessibilidade tem
prioridade, sem apagar o tema escolhido. Fotos e registros editoriais do banco
não são modificados; apenas as chamadas institucionais da home foram ajustadas.

`npm run test:tema` verifica inicialização, alternância, persistência, abas,
armazenamento bloqueado, alto contraste, isolamento do admin e contraste da
paleta clara. A prévia local utiliza `DADOS_FIXTURE=scripts/dados-exemplo.json`:
são dados de demonstração; nunca publicar esse build.

### Nossa próxima parada

No admin, em Encontros, marque **Nós vamos a este encontro** somente quando a
presença do casal estiver confirmada. A opção é independente de **Data confirmada**.
A home destaca apenas um evento confirmado, não cancelado e ainda não encerrado.
Sem presença marcada, o destaque fica oculto. O navegador atualiza a escolha a cada
30 segundos e ao retornar à aba, usando o horário de término da agenda.
Alterações de cadastro (inclusive cancelamento) entram pelo processo normal de
publicação; uma página aberta não consulta o banco em tempo real.

Antes de publicar esta interface, aplicar
`supabase/migrations/202612010003_presenca_casal.sql`. A migração começa com todas
as presenças desmarcadas; não confirma participação em nenhum evento existente.
A preparação da Vercel foi retirada deste PR; a hospedagem segue na Cloudflare.
