# Prévia Vercel — etapa inicial, não é migração concluída

Projeto: casal-na-estrada, equipe agendai-teste.

- Build exclusivo de ambiente preview; recusa produção e fixtures remotas.
- Usa somente o canal de conteúdo publicado existente, sem credenciais privilegiadas.
- Fotos e vídeos permanecem na origem protegida da Cloudflare.
- /admin redireciona temporariamente para a origem atual; o HTML do admin não integra a saída.
- Cabeçalho noindex/nofollow/noarchive, robots Disallow e sem sitemap de preview.
- O build da Cloudflare e o site atual não são substituídos.
- Não utiliza backup D1 ou publicador Cloudflare na Vercel.

## Pendências antes de divulgar ou promover

1. Confirmar disponibilidade/atribuição do endereço curto desejado; nome do projeto não garante alias global.
2. Validar páginas, mídia (inclusive Range/HEAD para MP4) e headers remotamente.
3. Manter proteção de acesso da prévia. Noindex não é controle de acesso.
4. Adaptar publicação automática: salvar no painel atual NÃO recompila a prévia Vercel.
5. Integrar manutenção: HTML estático da prévia não obedece instantaneamente ao bloqueio do Worker; não promover enquanto não houver gate equivalente.
6. Validar MFA, origens autorizadas, CSP, APIs e recuperação antes de migrar admin.
7. Configurar redirecionamentos/canonical/SEO apenas na troca final autorizada.

Primeira tentativa sem target explícito foi classificada como production pela Vercel e cancelada. Nova tentativa usa staging, que a API mapeou para ambiente preview. Nenhuma troca de DNS/origem atual realizada.
