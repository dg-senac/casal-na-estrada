# Revisão de qualidade e manutenção

## Escopo e limites

Revisão dirigida de `src/lib`, agenda pública, organização do admin, dependências e cobertura automatizada. Não é uma certificação de ausência de bugs nem uma auditoria linha a linha de todo o repositório. Não houve alteração de banco remoto, conteúdo editorial, autenticação/MFA, RLS, publicação ou recuperação de emergência. As implementações desses mecanismos foram preservadas; suas regressões foram executadas localmente.

## Achados tratados

| Prioridade | Achado | Ação |
| --- | --- | --- |
| Alta | `npm audit` apontou DOMPurify vulnerável e `ws` transitivo de Miniflare/Wrangler (quatro entradas de gravidade alta contando dependentes). | DOMPurify atualizado para ^3.5.1; override de ws ^8.23.1, mantendo a linha 8 e as versões dos consumidores. Lockfile atualizado. Auditoria após instalação: zero vulnerabilidades conhecidas reportadas. |
| Média | Afinidade das histórias era recalculada dentro do comparador de ordenação, normalizando repetidamente as mesmas tags/cidade. | Normalização do post atual uma vez, Set para busca de tags e pontuação calculada uma vez por candidato. Preservados pesos, tags repetidas, exclusão de rascunhos, limite e desempates. |
| Baixa | Limites de horário de um encontro eram recalculados em agrupamento, contagem e atributos HTML. | Projeção local com limites calculados uma vez por encontro; compartilhada pelos consumidores da página. Sem mudar cálculo ou regras de encerramento. |
| Baixa | Exportador ICS criava TextEncoder para cada caractere da linha. | Uma instância por chamada de dobragem; limite UTF-8 de 75 octetos preservado. |

O override de ws deve ser reavaliado ao atualizar Miniflare/Wrangler para versões que já resolvam a dependência corrigida. Não foi usado `npm audit fix --force` nem downgrade dos emuladores.

## Achados preservados para trabalhos separados

- `src/scripts/admin.js`: aproximadamente 1.797 linhas, concentrando apresentação, edição e coordenação de chamadas. Há módulos extraídos, mas separar mais responsabilidades exige uma tarefa incremental própria e testes de integração, não uma reescrita geral neste patch.
- `src/lib/dados.ts`, `dataDe`: conversão permite instâncias de Date inválidas e normalização de datas impossíveis. Alterar o fallback atual para hoje ou rejeitar registros pode mudar o que aparece no site; requer definir primeiro como tratar conteúdo legado inválido. Não alterado silenciosamente.
- Validação HH:MM aparece no admin, leitor, calendário e banco. Parte dessa repetição é defesa em camadas. Uma futura extração pode unificar a camada JS/TS, mas as constraints SQL devem continuar independentes.
- Build ainda emite aviso de chunk acima de 500 kB. Avaliar divisão com medições de carregamento; não aumentar o limite apenas para esconder o aviso.
- Busca por TODO/FIXME/HACK/XXX em `src` não encontrou marcadores. Isso não comprova completude funcional. Não houve remoção de comentários úteis de segurança ou de arquivos de experimento que participam dos testes.
- Comentários sobre garantias locais/remotas nos testes de emergência foram preservados: são limites importantes, não código morto.

## Verificações executadas

- `npm audit --audit-level=moderate`: zero vulnerabilidades reportadas após correções.
- Descoberta: suíte existente e 100 comparações determinísticas com a implementação anterior (acentos, tags duplicadas, limites, datas, desempates e imutabilidade).
- Calendário, horários, segurança, editorial/percursos, tema e viagens: aprovados.
- Astro check (Node 22.23.4): 31 arquivos, zero erros/avisos/hints.
- Cloudflare local: build de fixture, dry-run e runtime de Worker/D1/mídia aprovados.
- MP4, HTML de descoberta/calendário, acessibilidade, SEO e cabeçalhos: aprovados.
- Suíte completa de emergência/recuperação: aprovada localmente com dados fictícios, sem operações remotas.

Uma primeira tentativa do teste HTML de MP4 usou o Node padrão 22.22.3 e foi recusada pelo Astro. Reexecutada com Node 22.23.4 e aprovada. Usar Node >=22.23.4 conforme `engines` do projeto.

O diretório dist gerado durante a revisão contém dados de teste e NÃO deve ser implantado. Testes locais não comprovam aparência em navegador real, sucesso do deploy ou funcionamento dos provedores em produção.
