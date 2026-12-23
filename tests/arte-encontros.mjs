import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Banco: coluna da arte com validação de URL.
const mig = readFileSync('supabase/migrations/202612140002_encontro_arte.sql', 'utf8');
assert.match(mig, /add column if not exists arte text/);
assert.match(mig, /arte is null or arte ~ '\^https:\/\//);

// Leitura: a URL vem do banco para a página.
const dados = readFileSync('src/lib/dados.ts', 'utf8');
assert.match(dados, /arte: texto\(l\.arte\)/);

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
assert.ok(pagina.includes('data-fechar'), 'botão de voltar');
assert.ok(pagina.includes('resumoEncontro'), 'linha resumida no card');
assert.ok(pagina.includes('data-lista'), 'lista some quando o detalhe abre');
assert.ok(pagina.includes('evento__thumb'), 'miniatura da arte no card');
const fechaArtigo = pagina.indexOf('</article>');
assert.ok(pagina.indexOf('btn-agenda') < fechaArtigo, 'link do Google Agenda segue dentro do artigo');
assert.ok(pagina.indexOf('data-relogio') < fechaArtigo, 'relógio segue dentro do artigo');

// Modal de primeira visita: uma pergunta, uma vez por navegador.
const footer = readFileSync('src/components/Footer.astro', 'utf8');
assert.ok(footer.includes('data-avisos-modal'), 'modal no rodapé (todas as páginas)');
assert.ok(footer.includes('casal-avisos-pedido'), 'marca no localStorage para não repetir');
assert.ok(footer.includes('alternarAvisos'), 'modal reutiliza o mesmo fluxo do botão de avisos');
assert.ok(footer.includes('data-avisos-sim') && footer.includes('data-avisos-nao'), 'aceitar e recusar');

console.log('Arte dos encontros e modal de avisos: migration, painel com recorte, card enxuto com detalhe e primeira visita aprovados.');
