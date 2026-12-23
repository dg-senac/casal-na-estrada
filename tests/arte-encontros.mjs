import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Banco: coluna da arte com validação de URL.
const mig = readFileSync('supabase/migrations/202612140002_encontro_arte.sql', 'utf8');
assert.match(mig, /add column if not exists arte text/);
assert.match(mig, /arte is null or arte ~ '\^https:\/\//);

// Leitura: a URL vem do banco para a página.
const dados = readFileSync('src/lib/dados.ts', 'utf8');
assert.match(dados, /arte: texto\(l\.arte\)/);

// Conteúdo publicado: a arte precisa estar na allowlist do hash do conteúdo,
// senão o agendamento nunca dispara build por causa de uma arte nova.
const conteudoArte = readFileSync('supabase/migrations/202612230001_conteudo_publicado_arte.sql', 'utf8');
assert.ok(conteudoArte.includes("''conferido_em'',''arte''"), 'arte deve entrar na allowlist do conteúdo publicado');

// Foto publicada: a arte precisa estar entre as referências servidas, senão a
// edge function devolve 404 e o card/detalhe fica sem imagem no site.
const fotoArte = readFileSync('supabase/migrations/202612230002_foto_publicada_arte.sql', 'utf8');
assert.ok(fotoArte.includes('e.arte FROM public.encontros e'), 'arte deve estar entre as fotos publicadas');

// Painel: bloco de arte com recorte, envio e devolução no salvar.
const editor = readFileSync('src/lib/editor-arte.js', 'utf8');
assert.match(editor, /toBlob/);
assert.match(editor, /BUCKET_RASCUNHOS/);
assert.match(editor, /urlFotoPrivada/);
assert.match(editor, /lerArte/);

const admin = readFileSync('src/scripts/admin.js', 'utf8');
assert.ok(admin.includes('pn-editor-arte'), 'formulário de encontro deve ter o bloco da arte');
assert.ok(admin.includes('montarEditorArte'), 'bloco deve ser montado');
assert.ok(admin.includes('editorArte.lerArte()'), 'a arte deve entrar no payload do salvar');

// Página pública: card enxuto com detalhe por trás (conteúdo completo
// continua no HTML para os testes de calendário/hora encontrarem).
const pagina = readFileSync('src/pages/encontros.astro', 'utf8');
assert.ok(pagina.includes('data-abrir'), 'card deve ser abrível');
assert.ok(pagina.includes('evento__detalhe'), 'detalhe deve estar no marcado');
assert.ok(pagina.includes('id="painel-detalhe"'), 'painel que recebe o detalhe');

// A arte não pode criar rolagem horizontal: coluna limitada no detalhe
// (a imagem declara width=1200 e num track auto ela vaza a página) e
// travagem global no site inteiro.
assert.ok(pagina.includes('grid-template-columns: minmax(0, 1fr);'), 'detalhe com coluna limitada para a arte não vazar');
const global = readFileSync('src/styles/global.css', 'utf8');
assert.ok(global.includes('overflow-x: clip'), 'site inteiro sem rolagem horizontal');

// A arte abre o detalhe numa moldura de pôster (borda rust, fundo escuro,
// nome do encontro) antes das informações — e aparece inteira, sem
// distorção em qualquer largura de tela (contain, não cover).
const marcaInfo = pagina.indexOf('class="evento__info"');
const marcaAcao = pagina.indexOf('class="evento__acao"');
const marcaMoldura = pagina.indexOf('class="evento__moldura"');
assert.ok(marcaMoldura > -1, 'detalhe tem moldura para a arte');
assert.ok(marcaMoldura < marcaInfo && marcaMoldura < marcaAcao, 'moldura da arte abre o detalhe, antes das informações');
assert.ok(pagina.includes('evento__moldura-nome'), 'moldura mostra o nome do encontro');
assert.ok(pagina.includes('object-fit: contain'), 'arte aparece inteira, sem distorção em qualquer tela');
assert.ok(pagina.indexOf("'arte'") < pagina.indexOf("'acao'"), 'área da arte é a primeira depois do voltar');
assert.ok(pagina.includes('data-fechar'), 'botão de voltar');
assert.ok(pagina.includes('resumoEncontro'), 'linha resumida no card');
assert.ok(pagina.includes('data-lista'), 'lista some quando o detalhe abre');
assert.ok(pagina.includes('evento__thumb'), 'miniatura da arte no card');
const fechaArtigo = pagina.indexOf('</article>');
assert.ok(pagina.indexOf('btn-agenda') < fechaArtigo, 'link do Google Agenda segue dentro do artigo');
assert.ok(pagina.indexOf('data-relogio') < fechaArtigo, 'relógio segue dentro do artigo');

// Nada de grade fóssila do design antigo roubando largura do detalhe.
// `.evento__acao` só existe no detalhe e a área vem do grid-template-areas:
// um grid-column solto aqui abria uma coluna implícita no celular e
// espremia o pôster e a informação numa coluna de ~90px.
assert.ok(
  !/\.evento__acao\s*\{[^}]*grid-column/.test(pagina),
  'sem grid-column fóssilo em evento__acao (coluna implícita espremia o detalhe)'
);
assert.ok(
  !/\.evento\s*\{[^}]*grid-template-columns:\s*90px/.test(pagina),
  'sem grid de90px do design antigo no artigo'
);
assert.ok(
  pagina.includes('scroll-margin-top: 7.5rem'),
  'painel do detalhe sobe o bastante para o voltar não ficar atrás do cabeçalho'
);

// Modal de primeira visita: uma pergunta, uma vez por navegador.
const footer = readFileSync('src/components/Footer.astro', 'utf8');
assert.ok(footer.includes('data-avisos-modal'), 'modal no rodapé (todas as páginas)');
assert.ok(footer.includes('casal-avisos-pedido'), 'marca no localStorage para não repetir');
assert.ok(footer.includes('alternarAvisos'), 'modal reutiliza o mesmo fluxo do botão de avisos');
assert.ok(footer.includes('data-avisos-sim') && footer.includes('data-avisos-nao'), 'aceitar e recusar');

console.log('Arte dos encontros e modal de avisos: migration, painel com recorte, card enxuto com detalhe e primeira visita aprovados.');
