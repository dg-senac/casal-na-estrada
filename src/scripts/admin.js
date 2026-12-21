import { montarEditorViagem } from '../lib/editor-viagem.js';
import { montarUploadVideo } from '../lib/video-upload.js';
import { abrirRevisaoEditorial } from '../lib/revisao-editorial.js';
import { criarPublicacaoCloudflare } from '../lib/publicacao-cloudflare.js';
import { instalarEmergenciaAdmin } from '../lib/emergencia-admin.js';
import { BUCKET_RASCUNHOS, urlFotoPrivada, criarPreviaPrivada } from '../lib/midia-privada.js';
/**
 * Painel do casal (/admin).
 *
 * Script único, sem framework: tela de entrada (e-mail + senha), lista de
 * publicações por seção e formulário de criação/edição com envio de fotos
 * comprimidas no próprio navegador para o Storage do Supabase.
 *
 * A chave usada aqui é a "publishable" (pública). Quem manda no que pode ser
 * escrito são as políticas RLS do banco: só usuário autenticado grava.
 */
import { createClient } from '@supabase/supabase-js';
import { criarControleAcesso } from '../lib/controle-acesso.js';
import { criarTelaMfa } from '../lib/mfa-painel.js';
import { criarRelogioInatividade, identificadorSessao } from '../lib/inatividade.js';
import { criarAvisoInatividade } from '../lib/aviso-inatividade.js';
import { marked } from 'marked';
import { fonteEncontro, dataConferencia } from '../lib/fonte-encontro.js';
import { camposFicha, tiposDistancia, lerFichaFormulario } from '../lib/ficha-rota.js';
import { montarEditorDestinos } from '../lib/editor-destinos.js';
import { sanitizarPrevia } from '../lib/previa-segura.js';
import { url as urlSegura } from '../lib/url';

// ---------------------------------------------------------------- configuração

const app = document.getElementById('pn-app');
const cfg = document.getElementById('pn-config');

const ENDERECO = import.meta.env.PUBLIC_SUPABASE_URL || cfg?.dataset.url || '';
const CHAVE = import.meta.env.PUBLIC_SUPABASE_ANON_KEY || cfg?.dataset.chave || '';
const BASE = cfg?.dataset.base || '/';

const supabase =
  ENDERECO && CHAVE
    ? createClient(ENDERECO, CHAVE, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      })
    : null;
const publicacaoCf = criarPublicacaoCloudflare({habilitado:import.meta.env.PUBLIC_EMERGENCIA_PARALELO === '1',origem:location.origin,obterSessao:async()=>{const {data,error}=await supabase.auth.getSession();if(error)throw error;return data.session;}});

// ---------------------------------------------------------------- utilidades

const esc = (valor) =>
  String(valor ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );

const hoje = () => new Date().toISOString().slice(0, 10);

const dataBR = (valor) => {
  if (!valor) return '';
  const s = String(valor).slice(0, 10);
  const [a, m, d] = s.split('-');
  return a && m && d ? `${d}/${m}/${a}` : s;
};

const slugDe = (texto, reserva = 'registro') =>
  (texto || reserva)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70) || reserva;

let toastTimer = null;
function avisar(mensagem, tom = 'ok') {
  document.querySelector('.pn-toast')?.remove();
  const el = document.createElement('div');
  el.className = 'pn-toast';
  el.dataset.tom = tom;
  el.textContent = mensagem;
  document.body.appendChild(el);
  requestAnimationFrame(() => (el.dataset.aberto = 'true'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), tom === 'erro' ? 7000 : 5000);
}

// ---------------------------------------------------------------- publicação

let publicacaoLigada = null; // null = ainda não conferi

/** Passos para ligar o token — aparecem no aviso do topo do painel. */
const PASSOS_TOKEN = `
  <ol>
    <li>
      Abra
      <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">
        github.com/settings/personal-access-tokens/new
      </a>
      — é o "Fine-grained token" do GitHub.
    </li>
    <li><b>Token name</b>: site casal &nbsp;·&nbsp; <b>Expiration</b>: 1 ano (ou sem expirar).</li>
    <li><b>Repository access</b> → <b>Only select repositories</b> → escolha <b>casal-na-estrada</b>.</li>
    <li>
      <b>Repository permissions</b> → <b>Actions</b>: <b>Read and write</b>.
      Não precisa marcar mais nada.
    </li>
    <li>Clique em <b>Generate token</b>, copie o código e cole no campo abaixo.</li>
  </ol>
`;

/** Chama a função de servidor que dispara o build do site. */
/**
 * Chama uma função do banco (RPC) e devolve a resposta já normalizada.
 * Vai pelo mesmo caminho que já salva as publicações — sem CORS, sem porta
 * extra: é o PostgREST respondendo.
 */
async function chamarRpc(nome, args = {}) {
  const { data, error } = await supabase.rpc(nome, args);

  if (error) {
    return {
      ok: false,
      erro: 'rpc',
      mensagem: 'Não consegui falar com o servidor. Confira a internet e tente de novo.',
    };
  }
  if (!data) {
    return { ok: false, erro: 'vazio', mensagem: 'O servidor respondeu vazio.' };
  }

  // A função devolve { ok, ... } como jsonb.
  return data;
}

/** Aviso no topo do painel quando a publicação na hora ainda não está ligada. */
function desenharBanner() {
  const caixa = document.getElementById('pn-faixa');
  if (!caixa) return;

  if (publicacaoLigada !== false) {
    caixa.innerHTML = '';
    return;
  }

  if(publicacaoCf){caixa.textContent='Publicação Cloudflare ainda não configurada. Os dados ficam salvos, mas falta cadastrar o Deploy Hook no servidor. Não cole token do GitHub aqui.';return;}

  caixa.innerHTML = `
    <div class="pn-aviso pn-aviso--faixa">
      <p>
        <strong>Falta ligar a publicação na hora.</strong> Do jeito que está, o site só
        atualiza quando o relógio do GitHub resolve rodar — e ele atrasa. Ligando aqui,
        cada publicação entra no ar em cerca de 1 minuto, sem você fazer mais nada.
      </p>
      <details>
        <summary>Como ligar (uma vez só, uns 2 minutos)</summary>
        ${PASSOS_TOKEN}
      </details>
      <div class="pn-acoes" style="margin-top:0.8rem">
        <input type="text" id="pn-token" placeholder="github_pat_…" autocomplete="off"
               spellcheck="false" style="flex:1;min-width:220px" />
        <button class="pn-btn" type="button" id="pn-salvar-token">Ligar publicação</button>
      </div>
    </div>
  `;

  document.getElementById('pn-salvar-token').addEventListener('click', async (ev) => {
    const botao = ev.currentTarget;
    const campo = document.getElementById('pn-token');
    const token = campo.value.trim();
    if (!token) {
      avisar('Cole o token do GitHub no campo.', 'erro');
      return;
    }
    botao.disabled = true;
    botao.textContent = 'Ligando…';
    const r = await chamarRpc('definir_token_github', { novo_token: token });
    botao.disabled = false;
    botao.textContent = 'Ligar publicação';
    if (!r.ok) {
      avisar(r.mensagem || 'Não consegui salvar o token.', 'erro');
      return;
    }
    publicacaoLigada = true;
    desenharBanner();
    campo.value = '';
    avisar('Publicação na hora ligada!');
    publicarSite();
  });
}

/** Confere no servidor se a publicação na hora está configurada. */
async function conferirPublicacao() {
  if(publicacaoCf){const r=await publicacaoCf.status();publicacaoLigada=Boolean(r.ok&&r.configurada);desenharBanner();return;}
  const r = await chamarRpc('status_publicacao');
  publicacaoLigada = Boolean(r.ok && r.configurada);
  desenharBanner();
  mostrarUltimaPublicacao(r.ultima_em);
}

/** "última publicação há 4 min" no topo do painel. */
function mostrarUltimaPublicacao(quando) {
  const alvo = document.getElementById('pn-ultima');
  if (!alvo) return;
  if (!quando) {
    alvo.textContent = '';
    return;
  }
  const minutos = Math.round((Date.now() - new Date(quando).getTime()) / 60000);
  alvo.textContent =
    minutos < 1
      ? 'publicado agora'
      : minutos < 60
        ? `publicado há ${minutos} min`
        : minutos < 1440
          ? `publicado há ${Math.round(minutos / 60)} h`
          : `publicado há ${Math.round(minutos / 1440)} d`;
  alvo.title = new Date(quando).toLocaleString('pt-BR');
}

/** Backup: baixa um JSON com todas as tabelas de conteúdo. */
async function baixarBackup() {
  try {
    const partes = {};
    for (const [chave, cfgSecao] of Object.entries(SECOES)) {
      const { data, error } = await supabase.from(cfgSecao.tabela).select('*');
      if (error) throw new Error(`${chave}: ${error.message}`);
      partes[chave] = data ?? [];
    }
    for (const [chave, cfgSecao] of Object.entries(SECOES)) {
      const filhos = cfgSecao.filhos?.fotos;
      if (!filhos) continue;
      const { data } = await supabase.from(filhos.tabela).select('*');
      partes[chave + '_fotos'] = data ?? [];
    }

    const conteudo = JSON.stringify(
      { gerado_em: new Date().toISOString(), tabelas: partes },
      null,
      2
    );
    const url = URL.createObjectURL(new Blob([conteudo], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `casal-na-estrada-backup-${hoje()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    avisar('Backup baixado.');
  } catch (erro) {
    avisar(`Não consegui montar o backup: ${erro.message}`, 'erro');
  }
}

/** Dispara o build e conta o resultado. Devolve true se o build saiu. */
async function publicarSite(prefixo = '') {
  if(publicacaoCf){const r=await publicacaoCf.solicitar();avisar(prefixo+(r.mensagem||'Confira o build na Cloudflare.'),r.ok?undefined:'erro');return r.ok;}
  const r = await chamarRpc('publicar_agora');

  if (r.ok) {
    avisar(`${prefixo}Site sendo publicado — em cerca de 1 minuto está no ar.`);
    return true;
  }

  if (r.erro === 'sem_token') {
    publicacaoLigada = false;
    desenharBanner();
    avisar(`${prefixo}Ligue a publicação na hora no aviso do topo do painel.`, 'erro');
    return false;
  }

  avisar(`${prefixo}${r.mensagem ?? 'Não consegui publicar agora.'}`, 'erro');
  return false;
}

// ---------------------------------------------------------------- seções

/**
 * Cada seção descreve a tabela, os campos do formulário e como o item aparece
 * na lista. `filhos` são as tabelas ligadas (fotos extras, vídeos).
 */
const SECOES = {
  diario: {
    tabela: 'posts',
    singular: 'publicação',
    plural: 'publicações',
    aba: 'Diário',
    ordem: { coluna: 'data', asc: false },
    campos: [
      { n: 'titulo', r: 'Título', t: 'texto', req: true },
      { n: 'data', r: 'Data', t: 'data', req: true, col: 3 },
      { n: 'tipo', r: 'Tipo', t: 'select', col: 3, opcoes: [
        ['relato', 'Relato de viagem'],
        ['crônica', 'Crônica'],
        ['notícia', 'Notícia'],
        ['aviso', 'Aviso'],
      ] },
      { n: 'local', r: 'Onde foi', t: 'texto', req: true, col: 4, dica: 'Cidade ou trecho. Ex.: Gravatá' },
      { n: 'uf', r: 'UF', t: 'texto', col: 2, max: 2 },
      { n: 'ficha_rota', r: 'Ficha da rota (opcional)', t: 'ficha' },
      { n: 'distancia', r: 'Distância', t: 'texto', col: 3, dica: 'Opcional. Ex.: 186 km' },
      { n: 'tags', r: 'Marcadores', t: 'tags', col: 3, dica: 'Separe por vírgula' },
      { n: 'resumo', r: 'Resumo', t: 'area', req: true, dica: 'Duas frases que aparecem no cartão e na home.' },
      { n: 'capa_url', r: 'Foto de capa', t: 'foto', req: true, mini: 'capa_mini', foco: 'capa_foco' },
      { n: 'capa_alt', r: 'Descrição da foto', t: 'texto', dica: 'Para quem não enxerga a imagem.' },
      { n: 'corpo', r: 'Texto da publicação', t: 'grande', dica: 'Aceita Markdown: **negrito**, ## subtítulo, - lista. Linha em branco separa parágrafos.' },
      { n: 'video_arquivo', r: 'Vídeo MP4', t: 'video', dica: 'Selecione o arquivo .mp4 do aparelho. Até 20 MB; recomendado H.264/AAC. Não é enviado ao YouTube.' },
      { n: 'video_youtube', r: 'Link antigo do YouTube (opcional)', t: 'youtube', dica: 'Compatibilidade com publicações antigas. O MP4 tem prioridade.' },
      { n: 'destaque', r: 'Destacar na home', t: 'sim' },
      { n: 'publicado', r: 'Publicado no site', t: 'sim', padrao: true },
    ],
    resumo: (r) => ({
      titulo: r.titulo,
      meta: `${dataBR(r.data)}${r.local ? ' · ' + r.local : ''}${r.uf ? '/' + r.uf : ''}`,
      foto: r.capa_url,
      link: r.publicado ? `${BASE}diario/${r.slug}/` : null,
    }),
  },

  galeria: {
    tabela: 'albuns',
    singular: 'álbum',
    plural: 'álbuns',
    aba: 'Galeria',
    ordem: { coluna: 'ordem', asc: true },
    campos: [
      { n: 'titulo', r: 'Nome do álbum', t: 'texto', req: true },
      { n: 'data', r: 'Data', t: 'data', req: true, col: 3 },
      { n: 'ordem', r: 'Ordem na galeria', t: 'numero', col: 3, dica: 'Menor aparece primeiro' },
      { n: 'local', r: 'Onde foi', t: 'texto', col: 4 },
      { n: 'capa_url', r: 'Foto de capa', t: 'foto', req: true, mini: 'capa_mini', foco: 'capa_foco' },
      { n: 'capa_alt', r: 'Descrição da capa', t: 'texto' },
      { n: 'descricao', r: 'Descrição do álbum', t: 'area' },
      { n: 'fotos', r: 'Fotos do álbum', t: 'fotos' },
      { n: 'videos', r: 'Vídeos do álbum', t: 'videos' },
      { n: 'publicado', r: 'Publicado no site', t: 'sim', padrao: true },
    ],
    filhos: {
      fotos: { tabela: 'album_fotos', fk: 'album_id', campos: ['url', 'legenda', 'vertical'] },
      videos: { tabela: 'album_videos', fk: 'album_id', campos: ['titulo', 'youtube', 'arquivo', 'credito'] },
    },
    resumo: (r) => ({
      titulo: r.titulo,
      meta: `${dataBR(r.data)}${r.local ? ' · ' + r.local : ''}`,
      foto: r.capa_url,
      link: r.publicado ? `${BASE}galeria/${r.slug}/` : null,
    }),
  },

  trofeus: {
    tabela: 'trofeus',
    singular: 'peça',
    plural: 'peças',
    aba: 'Troféus',
    ordem: { coluna: 'criado_em', asc: false },
    campos: [
      { n: 'evento', r: 'Nome do evento ou da peça', t: 'texto', req: true },
      { n: 'ano', r: 'Ano', t: 'numero', col: 2, dica: 'Deixe vazio se não lembrar' },
      { n: 'data', r: 'Data exata', t: 'data', col: 2 },
      { n: 'edicao', r: 'Edição', t: 'texto', col: 2, dica: 'Ex.: 5ª edição' },
      { n: 'cidade', r: 'Cidade / região', t: 'texto', col: 3 },
      { n: 'categoria', r: 'Categoria', t: 'texto', col: 3 },
      { n: 'nivel', r: 'Colocação', t: 'select', col: 3, opcoes: [
        ['laco', 'Participação'],
        ['ouro', '1º lugar'],
        ['prata', '2º lugar'],
        ['bronze', '3º lugar'],
      ] },
      { n: 'tipo', r: 'Categoria da peça', t: 'select', col: 3, dica: 'É o que separa a prateleira em Placas, Feito em casa e Lembranças. Troféu de encontro entra em "Participação" — ou em "Troféus de pódio", se a colocação for 1º, 2º ou 3º.', opcoes: [
        ['trofeu', 'Troféu de encontro'],
        ['placa', 'Placa de participação'],
        ['lembranca', 'Lembrança de viagem'],
        ['construcao', 'Feito em casa'],
      ] },
      { n: 'foto_url', r: 'Foto da peça', t: 'foto', req: true, mini: 'foto_mini', foco: 'foto_foco' },
      { n: 'foto_alt', r: 'Descrição da foto', t: 'texto' },
      { n: 'historia', r: 'A história da peça', t: 'area', req: true, dica: 'Duas a quatro frases: como ela chegou na prateleira.' },
      { n: 'nota', r: 'Frase de destaque', t: 'texto', dica: 'Opcional. Aparece em itálico na página da peça.' },
      { n: 'fotos', r: 'Fotos de detalhe', t: 'fotos' },
      { n: 'destaque', r: 'Destacar na home', t: 'sim' },
      { n: 'publicado', r: 'Publicado no site', t: 'sim', padrao: true },
    ],
    filhos: {
      fotos: { tabela: 'trofeu_fotos', fk: 'trofeu_id', campos: ['url', 'legenda'] },
    },
    slugFonte: 'evento',
    resumo: (r) => ({
      titulo: r.evento,
      meta: `${r.ano || 'sem ano'}${r.cidade ? ' · ' + r.cidade : ''}${r.edicao ? ' · ' + r.edicao : ''}`,
      foto: r.foto_url,
      link: r.publicado ? `${BASE}trofeus/${r.slug}/` : null,
    }),
  },

  encontros: {
    tabela: 'encontros',
    singular: 'encontro',
    plural: 'encontros',
    aba: 'Encontros',
    semSlug: true,
    ordem: { coluna: 'inicio', asc: true },
    campos: [
      { n: 'nome', r: 'Nome do encontro', t: 'texto', req: true },
      { n: 'inicio', r: 'Começa em', t: 'data', req: true, col: 3 },
      { n: 'fim', r: 'Termina em', t: 'data', col: 3 },
      { n: 'hora_inicio', r: 'Horário de início', t: 'hora', col: 3, dica: 'Opcional. Horário de Recife (UTC−03). Deixe vazio se ainda não souber.' },
      { n: 'hora_fim', r: 'Horário de término', t: 'hora', col: 3, dica: 'Opcional. Horário de Recife (UTC−03). Se passar da meia-noite, ajuste também a data em Termina em.' },
      { n: 'cidade', r: 'Cidade', t: 'texto', req: true, col: 4 },
      { n: 'uf', r: 'UF', t: 'texto', col: 2, max: 2 },
      { n: 'local', r: 'Local', t: 'texto', dica: 'Opcional. Ex.: Pátio de Eventos' },
      { n: 'observacao', r: 'Observação', t: 'area', dica: 'Opcional. Aparece embaixo do encontro.' },
      { n: 'fonte_url', r: 'Fonte oficial do encontro', t: 'texto', dica: 'Opcional. Link HTTP(S) do organizador ou da divulgação oficial. Não significa verificação automática.' },
      { n: 'conferido_em', r: 'Última conferência das informações', t: 'data', dica: 'Opcional. Preencha somente quando conferir as informações com a fonte. Não muda sozinho ao salvar.' },
      { n: 'confirmado', r: 'Data confirmada', t: 'sim', padrao: true },
      { n: 'presenca_casal', r: 'Nós vamos a este encontro', t: 'sim', padrao: false, dica: 'Destaca a próxima presença do casal na página inicial. Não é o mesmo que confirmar a data do evento.' },
      { n: 'publicado', r: 'Publicado no site', t: 'sim', padrao: true },
    ],
    resumo: (r) => ({
      titulo: r.nome,
      meta: `${dataBR(r.inicio)}${r.hora_inicio ? ' às ' + r.hora_inicio + ' (Recife)' : ''}${r.fim ? ' a ' + dataBR(r.fim) : ''}${r.hora_fim ? ' · término às ' + r.hora_fim : ''} · ${r.cidade || ''}${r.uf ? '/' + r.uf : ''}`,
      foto: null,
      link: r.publicado ? `${BASE}encontros/` : null,
    }),
  },
};

const ABAS = ['diario', 'galeria', 'trofeus', 'encontros'];

let usuario = null;
let mfaAtivo = false;
let abrirSeguranca = () => {};
let secaoAtual = 'inicio';
let consultaListaAtual = 0;
let editando = null; // registro em edição (ou null para novo)

// ---------------------------------------------------------------- entrada

function telaEntrada(mensagem = '') {
  app.innerHTML = `
    <div class="pn-entrada">
      <div class="pn-entrada__caixa">
        <p class="pn-marca">Casal na Estrada<span>Painel do casal</span></p>
        <p class="pn-sub">Entre com o e-mail e a senha de vocês para publicar no site.</p>
        ${mensagem ? `<p class="pn-aviso">${esc(mensagem)}</p>` : ''}
        <form id="pn-login">
          <label class="pn-campo">
            <span>E-mail</span>
            <input type="email" name="email" autocomplete="username" required />
          </label>
          <label class="pn-campo">
            <span>Senha</span>
            <input type="password" name="senha" autocomplete="current-password" required />
          </label>
          <div class="pn-acoes">
            <button class="pn-btn" type="submit">Entrar</button>
            <a class="pn-btn pn-btn--claro" href="${BASE}">Ver o site</a>
          </div>
        </form>
        <p class="pn-esqueci">
          Esqueceu a senha? Fale com quem cuida do site que a gente reabre o acesso.
        </p>
      </div>
    </div>
  `;

  const form = document.getElementById('pn-login');
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const botao = form.querySelector('button[type="submit"]');
    botao.disabled = true;
    botao.textContent = 'Entrando…';
    const { error } = await supabase.auth.signInWithPassword({
      email: form.email.value.trim(),
      password: form.senha.value,
    });
    botao.disabled = false;
    botao.textContent = 'Entrar';
    if (error) {
      avisar(traduzErro(error.message), 'erro');
    }
  });

}

function traduzErro(mensagem = '') {
  const m = mensagem.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-mail ou senha não conferem.';
  if (m.includes('email not confirmed')) return 'O e-mail ainda não foi confirmado.';
  if (m.includes('signups not allowed') || m.includes('signup is disabled'))
    return 'O cadastro já foi fechado. Use o e-mail e a senha combinados.';
  if (m.includes('user already registered')) return 'Esse e-mail já tem conta. Use "Entrar".';
  if (m.includes('password should be at least')) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (m.includes('failed to fetch') || m.includes('networkerror'))
    return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  return mensagem;
}

// ---------------------------------------------------------------- painel

function telaPainel() {
  app.innerHTML = `
    <header class="pn-topo">
      <p class="pn-topo__marca">Casal na Estrada <b>Painel</b></p>
      <div class="pn-topo__direita">
        <span class="pn-quem">${esc(usuario?.email ?? '')}</span>
        <span class="pn-ultima" id="pn-ultima"></span>
        <button id="pn-publicar" type="button" title="Manda o site para o ar agora">Publicar agora</button>
        <button id="pn-revisao" type="button">Revisão editorial</button>
        <button id="pn-backup" type="button" title="Baixa um arquivo com todo o conteúdo">Backup</button>
        <a href="${BASE}">Ver o site</a>
        <button id="pn-seguranca" type="button">${mfaAtivo ? '2FA ativo' : 'Ativar 2FA'}</button>
        <button id="pn-sair" type="button">Sair</button>
      </div>
    </header>
    <nav class="pn-abas" id="pn-abas">
      <button class="pn-aba" type="button" data-aba="inicio" aria-current="${
        secaoAtual === 'inicio'
      }">Início</button>
      ${ABAS.map(
        (s) =>
          `<button class="pn-aba" type="button" data-aba="${s}" aria-current="${
            s === secaoAtual
          }">${SECOES[s].aba}</button>`
      ).join('')}
      <button class="pn-aba" type="button" data-aba="aniversario" aria-current="${
        secaoAtual === 'aniversario'
      }" title="Aba temporária do aniversário">20 anos</button>
    </nav>
    <div class="pn-faixa" id="pn-faixa"></div>
    <main class="pn-area" id="pn-area"></main>
  `;

  instalarEmergenciaAdmin({habilitado:import.meta.env.PUBLIC_EMERGENCIA_PARALELO === '1', obterSessao:async()=>{const {data,error}=await supabase.auth.getSession();if(error)throw error;return data.session;}});

  document.getElementById('pn-publicar').addEventListener('click', (ev) => {
    const botao = ev.currentTarget;
    botao.disabled = true;
    publicarSite().finally(() => {
      botao.disabled = false;
    });
  });

  document.getElementById('pn-seguranca').addEventListener('click', () => {
    if (document.getElementById('pn-form') && !window.confirm('Abrir a segurança pode descartar alterações não salvas. Continuar?')) return;
    abrirSeguranca();
  });

  document.getElementById('pn-sair').addEventListener('click', async () => {
    await supabase.auth.signOut();
  });

  document.getElementById('pn-revisao').addEventListener('click', () => {
    if (document.getElementById('pn-form') && !window.confirm('Abrir a revisão pode descartar alterações não salvas. Continuar?')) return;
    consultaListaAtual++;
    const conta = usuario?.id;
    const destino = area();
    abrirRevisaoEditorial({area: destino, supabase,
      vigente: () => Boolean(conta && usuario?.id === conta && area() === destino),
      editar: (secao, registro) => {
        if (!registro) return;
        secaoAtual = secao;
        editando = registro;
        document.querySelectorAll('.pn-aba').forEach(b => b.setAttribute('aria-current', String(b.dataset.aba === secaoAtual)));
        formulario(registro);
      },
    });
  });

  document.getElementById('pn-backup').addEventListener('click', (ev) => {
    const botao = ev.currentTarget;
    botao.disabled = true;
    baixarBackup().finally(() => (botao.disabled = false));
  });

  document.getElementById('pn-abas').addEventListener('click', (ev) => {
    const botao = ev.target.closest('[data-aba]');
    if (!botao) return;
    secaoAtual = botao.dataset.aba;
    editando = null;
    document.querySelectorAll('.pn-aba').forEach((b) => {
      b.setAttribute('aria-current', String(b.dataset.aba === secaoAtual));
    });
    if (secaoAtual === 'inicio') homePainel();
    else if (secaoAtual === 'aniversario') painelAniversario(); // TEMPORÁRIO: aba do aniversário
    else lista();
  });

  if (secaoAtual === 'inicio') homePainel();
  else lista();
  conferirPublicacao();
}

const area = () => document.getElementById('pn-area');

function carregando(texto = 'Carregando…') {
  area().innerHTML = `<p class="pn-carregando">${esc(texto)}</p>`;
}

// ---------------------------------------------------------------- início

/**
 * Aba Início: atalhos de publicação, números do acervo e o próximo encontro.
 * É uma aba especial (fora do SECOES, como o "20 anos"): não tem tabela.
 */
async function homePainel() {
  const rodada = ++consultaListaAtual;
  const conta = usuario?.id;
  carregando('Abrindo o início…');

  // Consultas defensivas: se o banco falhar (ou o acesso mudar), a home
  // continua abrindo com os atalhos — só os números ficam de fora.
  let contagens = [];
  try {
    contagens = await Promise.all(
      Object.entries(SECOES).map(async ([chave, cfg]) => {
        const [total, fora] = await Promise.all([
          supabase.from(cfg.tabela).select('*', { count: 'exact', head: true }),
          supabase.from(cfg.tabela).select('*', { count: 'exact', head: true }).eq('publicado', false),
        ]);
        return { chave, cfg, count: total.count ?? 0, rascunhos: fora.count ?? 0 };
      })
    );
  } catch {
    contagens = [];
  }

  let proximos = null;
  try {
    const consulta = await supabase
      .from(SECOES.encontros.tabela)
      .select('id, nome, inicio, cidade, uf, confirmado')
      .eq('cancelado', false)
      .eq('publicado', true)
      .gte('inicio', new Date().toISOString().slice(0, 10))
      .order('inicio', { ascending: true })
      .limit(1);
    proximos = consulta.data ?? null;
  } catch {
    proximos = null;
  }

  if (rodada !== consultaListaAtual || !usuario || usuario.id !== conta || !area()) return;

  const proximo = proximos?.[0] ?? null;
  const dataProximo = proximo
    ? new Date(`${proximo.inicio}T12:00:00-03:00`).toLocaleDateString('pt-BR', {
        day: '2-digit', month: 'long', year: 'numeric',
      })
    : '';

  area().innerHTML = `
    <div class="pn-cabeca">
      <div>
        <h2>Início</h2>
        <p>Atalhos, números do acervo e o que vem por aí</p>
      </div>
    </div>
    <div class="pn-home">
      <section class="pn-home__bloco">
        <h3>Publicar</h3>
        <div class="pn-home__atalhos">
          ${ABAS.map(
            (chave) => `
            <button class="pn-btn pn-home__atalho" type="button" data-inicio-ir="${chave}">
              + Nova ${SECOES[chave].singular}
            </button>`
          ).join('')}
        </div>
      </section>

      <section class="pn-home__bloco">
        <h3>Acervo</h3>
        ${
          contagens.length
            ? `<ul class="pn-home__numeros">
          ${contagens
            .map(
              (c) => `
            <li>
              <b>${c.count}</b>
              <span>${c.cfg.plural}</span>
              ${c.rascunhos ? `<em>${c.rascunhos} fora do ar</em>` : ''}
            </li>`
            )
            .join('')}
        </ul>`
            : `<p class="pn-home__proximo">Os números do acervo não puderam ser carregados agora. Atualize a página.</p>`
        }
      </section>

      <section class="pn-home__bloco">
        <h3>Próximo encontro</h3>
        ${
          proximo
            ? `
          <p class="pn-home__proximo">
            <b>${esc(proximo.nome)}</b><br />
            ${dataProximo} · ${esc(proximo.cidade ?? '')}${proximo.uf ? ` — ${esc(proximo.uf)}` : ''}
            ${!proximo.confirmado ? '<br /><span class="pn-selo">a confirmar</span>' : ''}
          </p>
          <a class="pn-btn pn-btn--claro" href="${BASE}encontros/#encontro-${encodeURIComponent(
              proximo.id
            )}" target="_blank" rel="noopener">Ver na agenda ↗</a>`
            : `<p class="pn-home__proximo">Nenhum encontro futuro na agenda ainda.</p>`
        }
      </section>

      <section class="pn-home__bloco">
        <h3>Manutenção</h3>
        <div class="pn-home__atalhos">
          <button class="pn-btn pn-btn--claro" type="button" data-inicio-acao="publicar">Publicar agora</button>
          <button class="pn-btn pn-btn--claro" type="button" data-inicio-acao="revisao">Revisão editorial</button>
          <button class="pn-btn pn-btn--claro" type="button" data-inicio-acao="backup">Backup</button>
        </div>
      </section>
    </div>
    <p class="pn-aviso">Ao salvar, o site publica sozinho em cerca de <strong>1 minuto</strong>.</p>
  `;

  area().querySelectorAll('[data-inicio-ir]').forEach((botao) =>
    botao.addEventListener('click', () => {
      secaoAtual = botao.dataset.inicioIr;
      editando = null;
      document.querySelectorAll('.pn-aba').forEach((b) =>
        b.setAttribute('aria-current', String(b.dataset.aba === secaoAtual))
      );
      formulario(null);
    })
  );
  area().querySelectorAll('[data-inicio-acao]').forEach((botao) =>
    botao.addEventListener('click', () => {
      const id = { publicar: 'pn-publicar', revisao: 'pn-revisao', backup: 'pn-backup' }[
        botao.dataset.inicioAcao
      ];
      document.getElementById(id)?.click();
    })
  );
}

// ---------------------------------------------------------------- listagem

async function lista() {
  const rodadaLista = ++consultaListaAtual;
  const cfgSecao = SECOES[secaoAtual];
  // Aba Início não tem tabela: se cair aqui por engano, volta pra ela.
  if (!cfgSecao?.tabela) {
    homePainel();
    return;
  }
  const contaConsulta = usuario?.id;
  carregando();

  const consulta = supabase
    .from(cfgSecao.tabela)
    .select('*')
    .order(cfgSecao.ordem.coluna, { ascending: cfgSecao.ordem.asc });

  const { data, error } = await consulta;
  if (rodadaLista !== consultaListaAtual || !usuario || usuario.id !== contaConsulta || !area()) return;
  if (error) {
    area().innerHTML = `<p class="pn-aviso">Não consegui carregar a lista: ${esc(
      error.message
    )}</p>`;
    return;
  }

  const itens = data ?? [];
  area().innerHTML = `
    <div class="pn-cabeca">
      <div>
        <h2>${cfgSecao.aba}</h2>
        <p>${itens.length} ${itens.length === 1 ? cfgSecao.singular : cfgSecao.plural} cadastrad${
          itens.length === 1 ? 'a' : 'as'
        }</p>
      </div>
      <button class="pn-btn" id="pn-novo" type="button">+ Nova ${cfgSecao.singular}</button>
    </div>
    <p class="pn-aviso">
      Salve e o site publica sozinho: em cerca de <strong>1 minuto</strong> já está no ar.
    </p>
    ${
      itens.length > 3
        ? `<div class="pn-filtrar">
             <input id="pn-filtro" type="search" placeholder="Filtrar a lista pelo nome…" autocomplete="off" />
             <span id="pn-filtro-info"></span>
           </div>`
        : ''
    }
    ${
      itens.length === 0
        ? `<p class="pn-vazio">Nada cadastrado ainda. Comece pela primeira ${cfgSecao.singular}.</p>`
        : `<div class="pn-lista">${itens.map((r) => itemHTML(r)).join('')}</div>`
    }
  `;

  document.getElementById('pn-novo').addEventListener('click', () => formulario(null));

  const filtro = document.getElementById('pn-filtro');
  filtro?.addEventListener('input', () => {
    const semAcento = (texto) =>
      texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const termo = semAcento(filtro.value.trim());
    let achados = 0;
    area()
      .querySelectorAll('.pn-item')
      .forEach((item) => {
        const dentro = termo === '' || semAcento(item.textContent ?? '').includes(termo);
        item.hidden = !dentro;
        if (dentro) achados += 1;
      });
    const info = document.getElementById('pn-filtro-info');
    if (info) {
      info.textContent =
        termo === ''
          ? ''
          : `${achados} de ${itens.length} ${achados === 1 ? 'resultado' : 'resultados'}`;
    }
  });

  area()
    .querySelectorAll('[data-editar]')
    .forEach((botao) => {
      botao.addEventListener('click', () => {
        const registro = itens.find((r) => String(r.id) === botao.dataset.editar);
        if (registro) formulario(registro);
      });
    });

  area()
    .querySelectorAll('[data-excluir]')
    .forEach((botao) => {
      botao.addEventListener('click', () => excluir(botao.dataset.excluir, botao.dataset.nome));
    });

  area()
    .querySelectorAll('[data-cancelar]')
    .forEach((botao) => {
      botao.addEventListener('click', () => {
        const registro = itens.find((r) => String(r.id) === botao.dataset.cancelar);
        if (registro) cancelarEncontro(registro);
      });
    });
}

/**
 * Cancelar (ou reativar) um encontro.
 *
 * Cancelado não é apagado: o encontro continua na agenda do site, com o motivo
 * escrito embaixo do nome — quem ia se deslocar precisa saber por quê.
 */
function cancelarEncontro(registro) {
  const reativando = Boolean(registro.cancelado);
  const tela = document.createElement('div');
  tela.className = 'pn-dialogo';
  tela.innerHTML = `
    <form class="pn-dialogo__caixa" novalidate>
      <h2>${reativando ? 'Reativar encontro' : 'Cancelar encontro'}</h2>
      <p class="pn-dialogo__sub">
        ${esc(registro.nome)} · ${dataBR(registro.inicio)} · ${esc(registro.cidade ?? '')}${
          registro.uf ? '/' + esc(registro.uf) : ''
        }
      </p>
      ${
        reativando
          ? `<p class="pn-dialogo__texto">
               Ele volta para a agenda do site como se nada tivesse acontecido. O motivo
               escrito é apagado.
             </p>`
          : `<label class="pn-campo">
               <span>Por que está cancelando? <em>*</em></span>
               <textarea name="motivo" rows="3" maxlength="240"
                 placeholder="Ex.: o clube adiou para novembro por causa da chuva."></textarea>
               <small class="pn-dica">Esse texto aparece no site, embaixo do nome do encontro.</small>
             </label>`
      }
      <div class="pn-acoes">
        <button class="pn-btn ${reativando ? '' : 'pn-btn--perigo'}" type="submit" ${
          reativando ? '' : 'disabled'
        }>${reativando ? 'Reativar encontro' : 'Cancelar o encontro'}</button>
        <button class="pn-btn pn-btn--claro" type="button" data-fechar>Voltar</button>
      </div>
    </form>
  `;

  const caixa = tela.querySelector('form');
  const campo = tela.querySelector('[name="motivo"]');
  const confirmar = tela.querySelector('button[type="submit"]');

  const fechar = () => tela.remove();
  tela.querySelector('[data-fechar]').addEventListener('click', fechar);
  tela.addEventListener('click', (ev) => {
    if (ev.target === tela) fechar();
  });
  document.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key === 'Escape') fechar();
    },
    { once: true }
  );

  if (campo) {
    campo.addEventListener('input', () => {
      confirmar.disabled = campo.value.trim().length < 4;
    });
    setTimeout(() => campo.focus(), 60);
  }

  caixa.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const motivo = campo?.value.trim() ?? '';
    if (!reativando && motivo.length < 4) {
      avisar('Escreva o motivo do cancelamento — ele aparece no site.', 'erro');
      campo?.focus();
      return;
    }

    confirmar.disabled = true;
    confirmar.textContent = 'Salvando…';

    const mudanca = reativando
      ? { cancelado: false, motivo_cancelamento: null, cancelado_em: null }
      : {
          cancelado: true,
          motivo_cancelamento: motivo,
          cancelado_em: new Date().toISOString(),
        };

    const { error } = await supabase.from('encontros').update(mudanca).eq('id', registro.id);

    if (error) {
      confirmar.disabled = false;
      confirmar.textContent = reativando ? 'Reativar encontro' : 'Cancelar o encontro';
      avisar(`Não consegui salvar: ${error.message}`, 'erro');
      return;
    }

    fechar();
    avisar(
      reativando
        ? 'Encontro reativado. O site publica sozinho em cerca de 1 minuto.'
        : 'Encontro cancelado. O site mostra o motivo em cerca de 1 minuto.'
    );
    lista();
  });

  document.body.appendChild(tela);
}

function itemHTML(registro) {
  const cfgSecao = SECOES[secaoAtual];
  const info = cfgSecao.resumo(registro);

  const selos = [
    registro.publicado ? '' : '<span class="pn-selo pn-selo--rascunho">Fora do ar</span>',
    registro.cancelado ? '<span class="pn-selo pn-selo--cancelado">Cancelado</span>' : '',
  ].join('');
  const selo = selos;

  // Botão que só existe na aba de encontros: cancelar (ou reativar) o evento.
  const botaoCancelar =
    secaoAtual === 'encontros'
      ? `<button class="pn-btn ${registro.cancelado ? 'pn-btn--claro' : 'pn-btn--perigo'}"
           type="button" data-cancelar="${esc(registro.id)}">
           ${registro.cancelado ? 'Reativar' : 'Cancelar encontro'}
         </button>`
      : '';
  const link = info.link
    ? `<a class="pn-btn--texto" href="${esc(urlSegura(info.link))}" target="_blank" rel="noopener">ver no site ↗</a>`
    : '';

  return `
    <article class="pn-item">
      ${
        info.foto
          ? `<img class="pn-item__foto" src="${esc(info.foto)}" alt="" loading="lazy" />`
          : `<span class="pn-item__foto"></span>`
      }
      <div class="pn-item__texto">
        <h3>${esc(info.titulo)}${selo}</h3>
        <p>${esc(info.meta)} ${link}</p>
        ${
          registro.cancelado
            ? `<p class="pn-item__motivo">Motivo: ${esc(registro.motivo_cancelamento || 'não informado')}</p>`
            : ''
        }
      </div>
      <div class="pn-item__acoes">
        ${botaoCancelar}
        <button class="pn-btn pn-btn--claro" type="button" data-editar="${esc(registro.id)}">Editar</button>
        <button class="pn-btn pn-btn--claro pn-btn--perigo" type="button"
          data-excluir="${esc(registro.id)}" data-nome="${esc(info.titulo)}">Excluir</button>
      </div>
    </article>
  `;
}

async function excluir(id, nome) {
  if (!confirm(`Excluir "${nome}"? Isso não dá para desfazer.`)) return;
  const { error } = await supabase.from(SECOES[secaoAtual].tabela).delete().eq('id', id);
  if (error) {
    avisar(`Não consegui excluir: ${error.message}`, 'erro');
    return;
  }
  lista();
  if(publicacaoCf){await publicarSite('Excluído e salvo no banco. ');return;}
  avisar(
    publicacaoLigada === false
      ? 'Excluído! Ligue a publicação na hora no aviso do topo.'
      : 'Excluído! O site publica sozinho em cerca de 1 minuto.'
  );
}

// ---------------------------------------------------------------- formulário

let uploadsVideo = 0;
function controleVideo(valor = '', nome = '') {
  return `<div data-upload-video>
    <input type="hidden" ${nome ? `name="${esc(nome)}"` : ''} data-video-valor value="${esc(valor)}" />
    <label>Selecionar vídeo MP4 (até 20 MB)<input type="file" accept="video/mp4,.mp4" data-video-input /></label>
    <button class="pn-btn--texto" type="button" data-video-previa>Carregar prévia</button>
    <video controls preload="none" playsinline hidden aria-label="Prévia do vídeo enviado"></video>
    <button class="pn-btn--texto" type="button" data-video-remover>Remover vídeo</button>
    <p role="status" data-video-status></p>
  </div>`;
}
function prepararVideo(bloco) {
  const conta = usuario?.id;
  montarUploadVideo(bloco, {vigente: () => Boolean(conta && usuario?.id === conta), ocupado: delta => { uploadsVideo += delta; },
    enviar: async arquivo => {
      const caminho = `v1/${crypto.randomUUID()}.mp4`;
      const {error} = await supabase.storage.from(BUCKET_RASCUNHOS).upload(caminho, arquivo, {contentType:'video/mp4',cacheControl:'0',upsert:false});
      if(error)throw new Error(`Falha ao enviar vídeo: ${error.message}`);
      return urlFotoPrivada(ENDERECO, caminho);
    },
  });
}

/* ------------------------------------------- aba temporária:20 anos (aniversário)
 * Pedido do casal (dez/2026): enviar o vídeo do aniversário pelo painel e
 * concluir com o botão "Publicar agora" do topo. O MP4 vai para o caminho fixo
 * que a página /20-anos lê (servido pelo worker /midia-protegida) — por isso o
 * vídeo continua no ar mesmo depois que esta aba for removida.
 * REMOVER quando o vídeo estiver no ar, a pedido do casal: este bloco, o
 * <button data-aba="aniversario"> no painel() e o desvio no clique das abas.
 */
const VIDEO_ANIV_CAMINHO = 'v1/20202020-2020-4200-a200-202020202020.mp4';
/* O corte que vale é do BUCKET midia-rascunhos: file_size_limit =
   20.971.520 bytes (20 MiB), definido na migração video_mp4_privado —
   menor que o teto global de 50 MB do plano gratuito, e o menor vale.
   "The object exceeded the maximum allowed size" = passou desse número. */
const LIMITE_SUPABASE_BYTES = 20_971_520;
const LIMITE_VIDEO_ANIV = 60 * 1024 * 1024;

async function videoAniversarioValido(arquivo) {
  if (!arquivo || !/\.mp4$/i.test(arquivo.name || '') || !['', 'video/mp4'].includes(arquivo.type)) {
    throw new Error('Selecione um arquivo .mp4.');
  }
  if (arquivo.size < 16) throw new Error('O vídeo não pode estar vazio.');
  const mb = (arquivo.size / (1024 * 1024)).toFixed(1);
  if (arquivo.size >= LIMITE_SUPABASE_BYTES) {
    throw new Error(
      `Este arquivo tem ${mb} MB — ${arquivo.size.toLocaleString('pt-BR')} bytes. O bucket do Supabase corta em 20.971.520 bytes (20 MB). Comprima para menos de 19 MB (CapCut, HandBrake ou WhatsApp) e envie de novo.`
    );
  }
  if (arquivo.size > LIMITE_VIDEO_ANIV) throw new Error(`Arquivo grande demais (${mb} MB).`);
  const bytes = new Uint8Array(await arquivo.slice(0, 64).arrayBuffer());
  const texto = new TextDecoder('ascii').decode(bytes);
  if (texto.slice(4, 8) !== 'ftyp' || !/(isom|iso[2-9]|mp4[12]|avc1|M4V |dash)/.test(texto.slice(8))) {
    throw new Error('O arquivo não parece um MP4 compatível. Exporte em MP4 (H.264/AAC).');
  }
}

function painelAniversario() {
  const destino = area();
  destino.innerHTML = `
    <div class="pn-secao">
      <h2>Vídeo dos20 anos <em>(aba temporária)</em></h2>
      <p class="pn-dica">Escolha o MP4 da surpresa — menos de <b>20 MB</b>: o bucket do Supabase corta em 20.971.520 bytes (o Windows mostra isso como ~20,0 MB; deixe abaixo de 19 MB para garantir). O arquivo vai para o espaço fixo da página <b>/20-anos</b>. Depois do envio, clique em <b>Publicar agora</b> no topo. Se o vídeo não tocar depois de publicado, avise — há uma trava de publicação no servidor que a gente resolve junto. Quando tudo estiver no ar, peça para remover esta aba.</p>
      <div data-upload-video>
        <video controls preload="none" playsinline hidden aria-label="Prévia do vídeo do aniversário"></video>
        <label>Selecionar vídeo MP4 (até 19 MB)<input type="file" accept="video/mp4,.mp4" data-aniv-input /></label>
        <p role="status" data-aniv-status>Escolha o arquivo para enviar.</p>
      </div>
    </div>`;

  const entrada = destino.querySelector('[data-aniv-input]');
  const status = destino.querySelector('[data-aniv-status]');
  const previa = destino.querySelector('video');
  const nome = VIDEO_ANIV_CAMINHO.split('/')[1];

  // Estado anterior: se o caminho fixo já recebeu um vídeo, avisa antes do envio.
  supabase.storage
    .from(BUCKET_RASCUNHOS)
    .list('v1', { search: nome })
    .then((res) => {
      if (!status?.isConnected) return;
      if (Array.isArray(res.data) && res.data.some((item) => item.name === nome)) {
        status.textContent = 'Já existe um vídeo enviado aqui. Enviar outro arquivo substitui o atual.';
      }
    })
    .catch(() => {});

  entrada?.addEventListener('change', async () => {
    const arquivo = entrada.files?.[0];
    if (!arquivo || !status?.isConnected) return;
    entrada.disabled = true;
    try {
      await videoAniversarioValido(arquivo);
      status.textContent = 'Enviando o vídeo… aguarde antes de publicar.';
      const { error } = await supabase.storage
        .from(BUCKET_RASCUNHOS)
        .upload(VIDEO_ANIV_CAMINHO, arquivo, { contentType: 'video/mp4', cacheControl: '0', upsert: true });
      if (error) {
        error.mb = (arquivo.size / (1024 * 1024)).toFixed(1);
        throw error;
      }
      const { data: blob, error: baixo } = await supabase.storage
        .from(BUCKET_RASCUNHOS)
        .download(VIDEO_ANIV_CAMINHO);
      if (!baixo && blob && previa?.isConnected) {
        if (previa.src.startsWith('blob:')) URL.revokeObjectURL(previa.src);
        previa.src = URL.createObjectURL(blob);
        previa.hidden = false;
      }
      status.textContent =
        '✅ Vídeo enviado! Agora clique em Publicar agora no topo para concluir. Depois me avise que eu removo esta aba.';
    } catch (erro) {
      if (status?.isConnected) {
        const msg = String(erro?.message || 'Falha no envio. Tente de novo.');
        const recusaTamanho =
          erro?.statusCode === '413' || /exceeded the maximum allowed size|payload too large/i.test(msg);
        status.textContent = recusaTamanho
          ? `O Supabase recusou o envio: “${msg}” (arquivo: ${erro.mb ?? '?'} MB). O bucket midia-rascunhos corta em 20.971.520 bytes (20 MB). Comprima para menos de 19 MB e reenvie.`
          : msg;
      }
    } finally {
      if (entrada.isConnected) {
        entrada.disabled = false;
        entrada.value = '';
      }
    }
  });
}

function campoHTML(campo, valor, registro = null) {
  const span = campo.col ? ` style="grid-column: span ${campo.col}"` : '';
  const obrigatorio = campo.req ? ' <em>*</em>' : '';
  const dica = campo.dica ? `<small class="pn-dica">${esc(campo.dica)}</small>` : '';
  const v = valor ?? '';

  if (campo.t === 'ficha') {
    const ficha = valor && typeof valor === 'object' ? valor : {};
    return `<fieldset class="pn-campo" style="grid-column: 1 / -1"><legend>Ficha da rota (opcional)</legend>
      <p class="pn-dica">Preencha só o que souber. Campos vazios não aparecem no relato. A distância usa o campo Distância do cadastro; indique se é somente ida ou ida e volta. As condições do asfalto são as observadas na viagem, não uma garantia atual.</p>
      ${camposFicha.map(([chave,rotulo,tipo]) => {
        const nome = `ficha_${chave}`;
        const v = typeof ficha[chave] === 'string' ? ficha[chave] : '';
        let input;
        if (tipo === 'select') input = `<select name="${nome}"><option value="">Não informar</option>${Object.entries(tiposDistancia).map(([id,label]) => `<option value="${id}" ${v === id ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
        else if (tipo === 'area') input = `<textarea name="${nome}" maxlength="1000">${esc(v)}</textarea>`;
        else input = `<input name="${nome}" type="${tipo === 'data' ? 'date' : 'text'}" value="${esc(v)}" maxlength="1000" />`;
        return `<label>${esc(rotulo)}${input}</label>`;
      }).join('')}
    </fieldset>`;
  }

  if (campo.t === 'sim') {
    return `<label class="pn-check"${span}>
      <input type="checkbox" name="${campo.n}" ${valor ? 'checked' : ''} />
      ${esc(campo.r)}
    </label>`;
  }

  let controle = '';
  switch (campo.t) {
    case 'area':
      controle = `<textarea name="${campo.n}" ${campo.req ? 'required' : ''}>${esc(v)}</textarea>`;
      break;
    case 'grande':
      controle = `<textarea class="pn-grande" name="${campo.n}">${esc(v)}</textarea>`;
      break;
    case 'select':
      controle = `<select name="${campo.n}">${campo.opcoes
        .map(
          ([valor2, rotulo]) =>
            `<option value="${valor2}" ${String(v) === valor2 ? 'selected' : ''}>${esc(
              rotulo
            )}</option>`
        )
        .join('')}</select>`;
      break;
    case 'hora':
      controle = `<input type="time" name="${campo.n}" value="${esc(v)}" step="60" />`;
      break;
    case 'data':
      controle = `<input type="date" name="${campo.n}" value="${esc(
        String(v).slice(0, 10)
      )}" ${campo.req ? 'required' : ''} />`;
      break;
    case 'numero':
      controle = `<input type="number" name="${campo.n}" value="${esc(v)}" ${
        campo.req ? 'required' : ''
      } />`;
      break;
    case 'tags':
      controle = `<input type="text" name="${campo.n}" value="${esc(
        Array.isArray(v) ? v.join(', ') : v
      )}" />`;
      break;
    case 'youtube':
      controle = `<input type="text" name="${campo.n}" value="${esc(v)}" placeholder="https://youtu.be/..." />`;
      break;
    case 'foto': {
      const mini = campo.mini ? registro?.[campo.mini] ?? '' : '';
      const foco = campo.foco ? registro?.[campo.foco] ?? '' : '';
      return `<div class="pn-campo"${span}>
        <span>${esc(campo.r)}${obrigatorio}</span>
        <div class="pn-upload" data-upload="${campo.n}" data-obrigatorio="${campo.req ? '1' : ''}"
             ${campo.mini ? `data-mini-col="${campo.mini}"` : ''}
             ${campo.foco ? `data-foco-col="${campo.foco}"` : ''}>
          <div class="pn-upload__previa" data-previa>
            ${
              v
                ? `<img src="${esc(v)}" alt="" />`
                : 'Nenhuma foto escolhida'
            }
          </div>
          <input type="hidden" name="${campo.n}" value="${esc(v)}" />
          ${campo.mini ? `<input type="hidden" data-mini value="${esc(mini)}" />` : ''}
          <div class="pn-upload__barra" data-barra><i></i></div>
          <div class="pn-acoes">
            <label class="pn-btn pn-btn--claro" style="cursor:pointer">
              ${v ? 'Trocar foto' : 'Escolher foto'}
              <input type="file" accept="image/*" data-arquivo hidden />
            </label>
            <button class="pn-btn--texto" type="button" data-remover-foto ${
              v ? '' : 'hidden'
            }>remover</button>
          </div>
          ${
            campo.foco
              ? `<div class="pn-foco" data-foco-bloco ${v ? '' : 'hidden'}>
                   <p class="pn-dica">Toque no ponto da foto que precisa aparecer no recorte do site.</p>
                   <div class="pn-foco__area" data-foco-area>
                     ${v ? `<img src="${esc(v)}" alt="" data-foco-img />` : ''}
                     <span class="pn-foco__mira" data-foco-mira></span>
                   </div>
                   <div class="pn-acoes">
                     <button class="pn-btn--texto" type="button" data-foco-limpar>voltar ao centro</button>
                   </div>
                   <input type="hidden" data-foco value="${esc(foco)}" />
                 </div>`
              : ''
          }
          ${dica}
        </div>
      </div>`;
    }
    case 'fotos':
      return `<div class="pn-secao" data-fotos="${campo.n}">
        <h3>${esc(campo.r)}</h3>
        <div class="pn-fotos" data-lista></div>
        <label class="pn-btn pn-btn--claro" style="cursor:pointer;margin-top:0.6rem">
          + Adicionar fotos
          <input type="file" accept="image/*" multiple data-arquivo hidden />
        </label>
        <div class="pn-upload__barra" data-barra style="margin-top:0.6rem"><i></i></div>
        ${dica}
      </div>`;
    case 'video':
      return `<div class="pn-secao"><h3>${esc(campo.r)}</h3>${controleVideo(v, campo.n)}${dica}</div>`;
    case 'videos':
      return `<div class="pn-secao" data-videos="${campo.n}">
        <h3>${esc(campo.r)}</h3>
        <div class="pn-fotos" data-lista></div>
        <button class="pn-btn pn-btn--claro" type="button" data-add-video style="margin-top:0.6rem">
          + Adicionar vídeo
        </button>
        ${dica}
      </div>`;
    default:
      controle = `<input type="text" name="${campo.n}" value="${esc(v)}" ${
        campo.max ? `maxlength="${campo.max}"` : ''
      } ${campo.req ? 'required' : ''} />`;
  }

  return `<label class="pn-campo"${span}>
    <span>${esc(campo.r)}${obrigatorio}</span>
    ${controle}
    ${dica}
  </label>`;
}

function formulario(registro) {
  const cfgSecao = SECOES[secaoAtual];
  // Registro sem id = cópia nova (botão "Duplicar"): salva como inserção.
  editando = registro?.id ? registro : null;
  const valores = {};
  for (const campo of cfgSecao.campos) {
    if (campo.t === 'sim') {
      valores[campo.n] = registro ? Boolean(registro[campo.n]) : Boolean(campo.padrao);
    } else if (campo.t === 'select') {
      valores[campo.n] = registro?.[campo.n] ?? campo.opcoes[0][0];
    } else if (campo.t === 'numero') {
      valores[campo.n] = registro?.[campo.n] ?? '';
    } else if (campo.t === 'tags') {
      valores[campo.n] = registro?.[campo.n] ?? [];
    } else if (campo.t === 'fotos' || campo.t === 'videos') {
      valores[campo.n] = [];
    } else if (campo.n === 'ordem') {
      valores[campo.n] = registro?.ordem ?? 99;
    } else if (campo.t === 'data') {
      valores[campo.n] = registro?.[campo.n]
        ? String(registro[campo.n]).slice(0, 10)
        : campo.req
          ? hoje()
          : '';
    } else {
      valores[campo.n] = registro?.[campo.n] ?? '';
    }
  }

  area().innerHTML = `
    <div class="pn-cabeca">
      <div>
        <h2>${registro ? 'Editar' : 'Nova'} ${cfgSecao.singular}</h2>
        <p>${registro ? 'Alterações entram no site na próxima atualização.' : 'Preencha os campos e salve.'}</p>
      </div>
      <button class="pn-btn pn-btn--claro" id="pn-voltar" type="button">← Voltar</button>
    </div>
    <form class="pn-form" id="pn-form">
      <div class="pn-grade">
        ${cfgSecao.campos.map((c) => campoHTML(c, valores[c.n], registro)).join('')}
      </div>
      ${['posts', 'trofeus'].includes(cfgSecao.tabela) ? '<section id="pn-destinos-mapa" class="pn-destinos-mapa"></section>' : ''}
      ${cfgSecao.tabela === 'posts' ? '<section class="pn-editor-viagem" id="pn-editor-viagem"></section>' : ''}
      <div class="pn-rodape-form">
        <button class="pn-btn" type="submit">Salvar</button>
        <button class="pn-btn pn-btn--claro" type="button" id="pn-previa">Prévia</button>
        ${
          editando
            ? '<button class="pn-btn pn-btn--claro" type="button" id="pn-duplicar">Duplicar</button>'
            : ''
        }
        <button class="pn-btn pn-btn--claro" type="button" id="pn-cancelar">Cancelar</button>
        <span class="pn-nota">Ao salvar, o site publica sozinho em cerca de 1 minuto.</span>
      </div>
    </form>
  `;

  document.getElementById('pn-voltar').addEventListener('click', lista);
  document.getElementById('pn-cancelar').addEventListener('click', lista);
  document.getElementById('pn-previa').addEventListener('click', () => mostrarPrevia());

  document.getElementById('pn-duplicar')?.addEventListener('click', () => {
    if (!registro) return;
    const copia = { ...registro, id: undefined, slug: undefined };
    if (copia.titulo) copia.titulo = `${copia.titulo} (cópia)`;
    if (copia.evento) copia.evento = `${copia.evento} (cópia)`;
    if ('publicado' in copia) copia.publicado = false;
    copia.viagem_ativa = false;
    formulario(copia);
    avisar('Cópia aberta. Ajuste o que quiser e salve — ela entra fora do ar.');
  });

  const destinosMapa = document.getElementById('pn-destinos-mapa');
  if (destinosMapa) montarEditorDestinos(destinosMapa, registro?.destinos_mapa ?? []);

  const editorViagem = document.getElementById('pn-editor-viagem');
  if (editorViagem) {
    const conta = usuario?.id;
    montarEditorViagem(editorViagem, {client:supabase, registro:registro ?? {}, tipo:document.querySelector('[name="tipo"]'),
      vigente:()=>Boolean(conta && usuario?.id===conta && editorViagem.isConnected)});
  }
  prepararUploads();
  prepararFilhos(registro);

  document.getElementById('pn-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    salvar(ev.currentTarget);
  });
}

// ---------------------------------------------------------------- uploads

/** Reduz a foto no navegador antes de enviar: 1600 px no maior lado, WebP 82%. */
async function comprimir(arquivo, maxLado = 1600, qualidade = 0.82) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(arquivo.type)) {
    throw new Error('O arquivo precisa ser uma foto (JPG, PNG, WEBP).');
  }
  if (arquivo.size > 10 * 1024 * 1024) throw new Error('A foto deve ter no máximo 10 MB.');
  let bitmap;
  try {
    bitmap = await createImageBitmap(arquivo);
  } catch {
    throw new Error(
      'Não consegui abrir essa foto. Se veio do iPhone em HEIC, exporte como JPG e tente de novo.'
    );
  }
  const escala = Math.min(1, maxLado / Math.max(bitmap.width, bitmap.height));
  const largura = Math.max(1, Math.round(bitmap.width * escala));
  const altura = Math.max(1, Math.round(bitmap.height * escala));
  const tela = document.createElement('canvas');
  tela.width = largura;
  tela.height = altura;
  tela.getContext('2d').drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();

  // WebP pesa bem menos; navegador antigo cai no JPEG sozinho.
  const blob =
    (await new Promise((ok) => tela.toBlob(ok, 'image/webp', qualidade))) ??
    (await new Promise((ok) => tela.toBlob(ok, 'image/jpeg', qualidade)));
  if (!blob) throw new Error('Não consegui preparar a imagem para envio.');
  return blob;
}

async function enviarFoto(arquivo, pasta, opcoes = {}) {
  const { maxLado = 1600, qualidade = 0.82 } = opcoes;
  const blob = await comprimir(arquivo, maxLado, qualidade);
  const extensao = blob.type === 'image/webp' ? 'webp' : 'jpg';
  const nome = `v1/${crypto.randomUUID()}.${extensao}`;
  const { error } = await supabase.storage.from(BUCKET_RASCUNHOS).upload(nome, blob, {
    contentType: blob.type || 'image/jpeg',
    cacheControl: '0',
    upsert: false,
  });
  if (error) throw new Error(`Falha ao enviar a foto: ${error.message}`);
  return urlFotoPrivada(ENDERECO, nome);
}

const nomeDaPasta = () => {
  const campo = SECOES[secaoAtual].slugFonte || 'titulo';
  const titulo = document.querySelector(`[name="${campo}"]`)?.value || '';
  return `${secaoAtual}/${slugDe(titulo, 'sem-nome')}`;
};

function progresso(barra, fracao) {
  if (!barra) return;
  barra.dataset.ativo = 'true';
  barra.querySelector('i').style.width = `${Math.round(fracao * 100)}%`;
}

function prepararUploads() {
  document.querySelectorAll('[data-upload-video]').forEach(prepararVideo);
  document.querySelectorAll('[data-upload]').forEach((bloco) => {
    const input = bloco.querySelector('[data-arquivo]');
    const oculto = bloco.querySelector('input[type="hidden"]');
    const previa = bloco.querySelector('[data-previa]');
    const barra = bloco.querySelector('[data-barra]');
    const remover = bloco.querySelector('[data-remover-foto]');

    const mini = bloco.querySelector('[data-mini]');

    input.addEventListener('change', async () => {
      const arquivo = input.files?.[0];
      if (!arquivo) return;
      try {
        progresso(barra, 0.15);
        const url = await enviarFoto(arquivo, nomeDaPasta());

        // Versão leve (900 px) que o site usa no celular e nos cartões.
        if (mini) {
          progresso(barra, 0.6);
          try {
            mini.value = await enviarFoto(arquivo, nomeDaPasta(), {
              maxLado: 900,
              qualidade: 0.78,
              sufixo: '-mini',
            });
          } catch {
            mini.value = ''; // sem miniatura o site usa a foto grande
          }
        }

        progresso(barra, 1);
        oculto.value = url;
        previa.innerHTML = `<img src="${esc(url)}" alt="" />`;
        if (remover) remover.hidden = false;
        montarAreaDeFoco(bloco, url);
        avisar('Foto enviada ao espaço privado. Ela só ficará pública quando vinculada a um registro publicado.');
      } catch (erro) {
        avisar(erro.message, 'erro');
      } finally {
        setTimeout(() => {
          barra.dataset.ativo = 'false';
          progresso(barra, 0);
        }, 600);
        input.value = '';
      }
    });

    remover?.addEventListener('click', () => {
      oculto.value = '';
      if (mini) mini.value = '';
      previa.textContent = 'Nenhuma foto escolhida';
      remover.hidden = true;
      bloco.querySelector('[data-foco-bloco]')?.setAttribute('hidden', '');
    });

    prepararFoco(bloco);
  });
}

/** Marca no próprio painel o ponto da foto que precisa ficar visível. */
function prepararFoco(bloco) {
  const area = bloco.querySelector('[data-foco-area]');
  const entrada = bloco.querySelector('[data-foco]');
  if (!area || !entrada) return;
  const mira = area.querySelector('[data-foco-mira]');

  const pintarMira = () => {
    const [x = '50%', y = '50%'] = (entrada.value || '50% 50%').split(' ');
    if (mira) {
      mira.style.left = x;
      mira.style.top = y;
    }
    area.dataset.marcado = entrada.value ? 'sim' : 'nao';
  };

  area.addEventListener('click', (ev) => {
    const caixa = area.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((ev.clientX - caixa.left) / caixa.width) * 100));
    const y = Math.min(100, Math.max(0, ((ev.clientY - caixa.top) / caixa.height) * 100));
    entrada.value = `${Math.round(x)}% ${Math.round(y)}%`;
    pintarMira();
  });

  bloco.querySelector('[data-foco-limpar]')?.addEventListener('click', () => {
    entrada.value = '';
    pintarMira();
  });

  pintarMira();
}

/** Troca a imagem do seletor de recorte quando chega uma foto nova. */
function montarAreaDeFoco(bloco, url) {
  const caixa = bloco.querySelector('[data-foco-bloco]');
  const area = bloco.querySelector('[data-foco-area]');
  if (!caixa || !area) return;
  caixa.removeAttribute('hidden');
  area.querySelector('[data-foco-img]')?.remove();
  const img = document.createElement('img');
  img.src = url;
  img.alt = '';
  img.dataset.focoImg = '';
  area.prepend(img);
  prepararFoco(bloco);
}

// ---------------------------------------------------------------- prévia

/** Mostra a publicação montada, do jeito que ela vai aparecer no site. */
function mostrarPrevia() {
  const pegar = (nome) => document.querySelector(`[name="${nome}"]`)?.value?.trim() ?? '';

  const titulo = pegar('titulo') || pegar('evento') || 'Sem título';
  const resumo = pegar('resumo') || pegar('historia') || '';
  const foto = pegar('capa_url') || pegar('foto_url');
  const alt = pegar('capa_alt') || pegar('foto_alt') || '';
  const corpo = pegar('corpo');
  const local = [pegar('local'), pegar('cidade'), pegar('uf')].filter(Boolean).join(' — ');
  const tipo = pegar('tipo') || secaoAtual;

  const html = corpo ? sanitizarPrevia(marked.parse(corpo, { async: false })) : '';

  const tela = document.createElement('div');
  tela.className = 'pn-visor';
  tela.innerHTML = `
    <div class="pn-visor__topo">
      <span>Prévia — ainda não está no site</span>
      <button class="pn-btn pn-btn--claro" type="button" data-fechar>Fechar ✕</button>
    </div>
    <div class="pn-visor__doc">
      <p class="pn-visor__kicker">${esc(tipo)}${local ? ` · ${esc(local)}` : ''}</p>
      <h1>${esc(titulo)}</h1>
      ${resumo ? `<p class="pn-visor__resumo">${esc(resumo)}</p>` : ''}
      ${foto ? `<img class="pn-visor__foto" src="${esc(foto)}" alt="${esc(alt)}" />` : ''}
      ${alt ? `<p class="pn-visor__legenda">${esc(alt)}</p>` : ''}
      <div class="pn-visor__corpo">${html}</div>
    </div>
  `;

  const fechar = () => tela.remove();
  tela.querySelector('[data-fechar]').addEventListener('click', fechar);
  tela.addEventListener('click', (ev) => {
    if (ev.target === tela) fechar();
  });
  document.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key === 'Escape') fechar();
    },
    { once: true }
  );

  document.body.appendChild(tela);
}

/** Fotos extras e vídeos: listas dinâmicas. */
function prepararFilhos(registro) {
  const cfgSecao = SECOES[secaoAtual];

  const blocoFotos = document.querySelector('[data-fotos]');
  if (blocoFotos) {
    const listaFotos = blocoFotos.querySelector('[data-lista]');
    const input = blocoFotos.querySelector('[data-arquivo]');
    const barra = blocoFotos.querySelector('[data-barra]');

    // Barra de lote: seleção múltipla com remover em conjunto.
    const barraLote = document.createElement('div');
    barraLote.className = 'pn-fotos-lote';
    barraLote.hidden = true;
    barraLote.innerHTML = `
      <span data-lote-contador>0 selecionadas</span>
      <button class="pn-btn pn-btn--claro" type="button" data-lote-todos>Selecionar todas</button>
      <button class="pn-btn pn-btn--claro" type="button" data-lote-limpar>Limpar</button>
      <button class="pn-btn pn-btn--perigo" type="button" data-lote-remover>Remover selecionadas</button>
    `;
    listaFotos.before(barraLote);
    const atualizarLote = () => {
      const total = listaFotos.querySelectorAll('.pn-foto-item').length;
      const marcadas = listaFotos.querySelectorAll('[data-marcar]:checked').length;
      barraLote.hidden = total < 2 && marcadas === 0;
      barraLote.querySelector('[data-lote-contador]').textContent = `${marcadas} ${marcadas === 1 ? 'selecionada' : 'selecionadas'}`;
      barraLote.querySelector('[data-lote-remover]').disabled = marcadas === 0;
    };
    barraLote.querySelector('[data-lote-todos]').addEventListener('click', () => {
      listaFotos.querySelectorAll('[data-marcar]').forEach((c) => { c.checked = true; });
      atualizarLote();
    });
    barraLote.querySelector('[data-lote-limpar]').addEventListener('click', () => {
      listaFotos.querySelectorAll('[data-marcar]').forEach((c) => { c.checked = false; });
      atualizarLote();
    });
    barraLote.querySelector('[data-lote-remover]').addEventListener('click', () => {
      const marcadas = [...listaFotos.querySelectorAll('[data-marcar]:checked')];
      if (!marcadas.length) return;
      if (!confirm(`Remover ${marcadas.length} ${marcadas.length === 1 ? 'foto' : 'fotos'} da lista?`)) return;
      marcadas.forEach((c) => c.closest('.pn-foto-item')?.remove());
      atualizarLote();
      avisar(`${marcadas.length} ${marcadas.length === 1 ? 'foto saiu' : 'fotos saíram'} da lista — lembre de salvar.`);
    });
    listaFotos.addEventListener('change', (ev) => {
      if (ev.target instanceof HTMLInputElement && ev.target.matches('[data-marcar]')) atualizarLote();
    });

    // Reordenar arrastando pelo pegador (desktop). A ordem do DOM vira o
    // campo `ordem` no salvar — nada de numerar à mão.
    let linhaArrastando = null;
    listaFotos.addEventListener('dragstart', (ev) => {
      const pega = ev.target instanceof Element ? ev.target.closest('[data-pega]') : null;
      if (!pega) {
        ev.preventDefault();
        return;
      }
      linhaArrastando = pega.closest('.pn-foto-item');
      linhaArrastando?.classList.add('pn-foto-item--indo');
      ev.dataTransfer?.setData('text/plain', 'foto');
      if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
    });
    listaFotos.addEventListener('dragover', (ev) => {
      if (!linhaArrastando) return;
      ev.preventDefault();
      const sob = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.pn-foto-item');
      if (!sob || sob === linhaArrastando || sob.parentElement !== listaFotos) return;
      const metade = sob.getBoundingClientRect().top + sob.offsetHeight / 2;
      listaFotos.insertBefore(linhaArrastando, ev.clientY < metade ? sob : sob.nextSibling);
    });
    listaFotos.addEventListener('drop', (ev) => ev.preventDefault());
    const fimDoArrasto = () => {
      linhaArrastando?.classList.remove('pn-foto-item--indo');
      linhaArrastando = null;
    };
    listaFotos.addEventListener('dragend', fimDoArrasto);

    const adicionarLinha = (url, legenda = '', vertical = false) => {
      const linha = document.createElement('div');
      linha.className = 'pn-foto-item';
      linha.dataset.url = url;
      linha.dataset.vertical = vertical ? '1' : '';
      linha.innerHTML = `
        <div class="pn-foto-item__controles">
          <input type="checkbox" data-marcar aria-label="Selecionar esta foto" title="Selecionar" />
          <span class="pn-foto-item__pega" data-pega draggable="true" title="Arraste para reordenar" aria-hidden="true">⠿</span>
          <button class="pn-foto-item__seta" type="button" data-mover="-1" aria-label="Mover para cima">↑</button>
          <button class="pn-foto-item__seta" type="button" data-mover="1" aria-label="Mover para baixo">↓</button>
        </div>
        <img src="${esc(url)}" alt="" />
        <div>
          <input type="text" data-legenda placeholder="Legenda (opcional)" value="${esc(legenda)}" />
          ${
            cfgSecao.filhos?.fotos?.campos?.includes('vertical')
              ? `<label class="pn-check" style="margin:0.35rem 0 0">
                   <input type="checkbox" data-eh-vertical ${vertical ? 'checked' : ''} /> foto em pé
                 </label>`
              : ''
          }
          <small>${esc(url.split('/').pop())}</small>
        </div>
        <button class="pn-btn--texto" type="button" data-tirar>remover</button>
      `;
      linha.querySelector('[data-tirar]').addEventListener('click', () => {
        linha.remove();
        atualizarLote();
      });
      // Setas reordenam em qualquer aparelho; o salvar grava a ordem do DOM.
      linha.querySelectorAll('[data-mover]').forEach((botao) =>
        botao.addEventListener('click', () => {
          const passo = Number(botao.dataset.mover);
          const irPara = passo < 0 ? linha.previousElementSibling : linha.nextElementSibling;
          if (!irPara?.classList.contains('pn-foto-item')) return;
          if (passo < 0) listaFotos.insertBefore(linha, irPara);
          else listaFotos.insertBefore(irPara, linha);
          linha.querySelector(`[data-mover="${passo}"]`)?.focus();
        })
      );
      listaFotos.appendChild(linha);
      atualizarLote();
    };

    if (registro && cfgSecao.filhos?.fotos) {
      supabase
        .from(cfgSecao.filhos.fotos.tabela)
        .select('*')
        .eq(cfgSecao.filhos.fotos.fk, registro.id)
        .order('ordem')
        .then(({ data: linhas }) => {
          (linhas ?? []).forEach((l) => adicionarLinha(l.url, l.legenda ?? '', l.vertical));
        });
    }

    input.addEventListener('change', async () => {
      const arquivos = [...(input.files ?? [])];
      if (!arquivos.length) return;
      let feitas = 0;
      for (const arquivo of arquivos) {
        try {
          progresso(barra, feitas / arquivos.length);
          const url = await enviarFoto(arquivo, nomeDaPasta());
          adicionarLinha(url);
        } catch (erro) {
          avisar(erro.message, 'erro');
        }
        feitas += 1;
        progresso(barra, feitas / arquivos.length);
      }
      setTimeout(() => {
        barra.dataset.ativo = 'false';
        progresso(barra, 0);
      }, 600);
      input.value = '';
    });
  }

  const blocoVideos = document.querySelector('[data-videos]');
  if (blocoVideos) {
    const listaVideos = blocoVideos.querySelector('[data-lista]');

    const adicionarVideo = (titulo = '', youtube = '', credito = '', arquivo = '') => {
      const linha = document.createElement('div');
      linha.className = 'pn-video-item';
      linha.innerHTML = `
        <input type="text" data-v-titulo placeholder="Título do vídeo" value="${esc(titulo)}" />
        ${controleVideo(arquivo)}
        <input type="hidden" data-v-youtube value="${esc(youtube)}" />
        <button class="pn-btn--texto" type="button" data-tirar>remover</button>
        <input type="text" data-v-credito placeholder="Quem gravou (opcional)" value="${esc(credito)}" />
      `;
      linha.querySelector('[data-tirar]').addEventListener('click', () => linha.remove());
      listaVideos.appendChild(linha);
      prepararVideo(linha.querySelector('[data-upload-video]'));
    };

    if (registro && cfgSecao.filhos?.videos) {
      blocoVideos.dataset.carregando = 'true';
      supabase
        .from(cfgSecao.filhos.videos.tabela)
        .select('*')
        .eq(cfgSecao.filhos.videos.fk, registro.id)
        .order('ordem')
        .then(({ data: linhas, error }) => {
          blocoVideos.dataset.carregando = 'false';
          if (error) { blocoVideos.dataset.erro = 'true'; avisar('Falha ao carregar vídeos. Reabra o álbum antes de salvar.', 'erro'); return; }
          if (!blocoVideos.isConnected) return;
          (linhas ?? []).forEach((l) => adicionarVideo(l.titulo, l.youtube ?? '', l.credito ?? '', l.arquivo ?? ''));
        });
    }

    blocoVideos.querySelector('[data-add-video]').addEventListener('click', () => adicionarVideo());
  }
}

// ---------------------------------------------------------------- salvar

async function salvar(form) {
  const cfgSecao = SECOES[secaoAtual];
  const botao = form.querySelector('button[type="submit"]');
  if (uploadsVideo > 0) { avisar('Aguarde o envio dos vídeos terminar antes de salvar.', 'erro'); return; }
  const blocoVideos = form.querySelector('[data-videos]');
  if (blocoVideos?.dataset.carregando === 'true' || blocoVideos?.dataset.erro === 'true') { avisar('A lista de vídeos ainda não carregou. Aguarde ou reabra o álbum antes de salvar.', 'erro'); return; }
  for (const linha of form.querySelectorAll('.pn-video-item')) {
    if (!linha.querySelector('[data-v-titulo]').value.trim() || (!linha.querySelector('[data-video-valor]').value.trim() && !linha.querySelector('[data-v-youtube]').value.trim())) { avisar('Cada vídeo precisa de título e arquivo enviado. Remova as linhas vazias.', 'erro'); return; }
  }
  const dados = {};
  const editorViagem = form.querySelector('#pn-editor-viagem');
  if (editorViagem) {
    try { Object.assign(dados, editorViagem.lerViagem()); }
    catch (erro) { avisar(erro.message, 'erro'); return; }
  }
  const editorMapa = form.querySelector('#pn-destinos-mapa');
  if (editorMapa) {
    try { dados.destinos_mapa = editorMapa.lerDestinos(); }
    catch (erro) { avisar(erro.message, 'erro'); return; }
  }

  for (const campo of cfgSecao.campos) {
    if (campo.t === 'ficha') {
      try { dados[campo.n] = lerFichaFormulario(form); }
      catch (erro) { avisar(erro.message, 'erro'); return; }
      continue;
    }
    if (campo.t === 'fotos' || campo.t === 'videos') continue;

    if (campo.t === 'sim') {
      dados[campo.n] = form.querySelector(`[name="${campo.n}"]`).checked;
      continue;
    }

    const entrada = form.querySelector(`[name="${campo.n}"]`);
    let valor = entrada?.value?.trim?.() ?? '';

    if (campo.req && !valor) {
      avisar(`Falta preencher: ${campo.r}`, 'erro');
      entrada?.focus();
      return;
    }

    if (campo.t === 'tags') {
      dados[campo.n] = valor
        ? valor.split(',').map((t) => t.trim()).filter(Boolean)
        : [];
      continue;
    }
    if (campo.t === 'numero') {
      // "ordem" é NOT NULL no banco: vazio volta para o padrão (fim da lista).
      if (valor === '' && campo.n === 'ordem') dados[campo.n] = 99;
      else dados[campo.n] = valor === '' ? null : Number(valor);
      continue;
    }
    dados[campo.n] = valor === '' ? null : valor;
  }

  if (cfgSecao.tabela === 'encontros') {
    if ([dados.hora_inicio, dados.hora_fim].some(hora => hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora))) { avisar('Informe um horário válido no formato HH:MM.', 'erro'); return; }
    if (dados.fonte_url && !fonteEncontro(dados.fonte_url)) { avisar('Informe um link HTTP(S) válido para a fonte, sem usuário ou senha.', 'erro'); return; }
    if (dados.conferido_em && !dataConferencia(dados.conferido_em)) { avisar('Informe uma data de conferência válida.', 'erro'); return; }
    if (dados.hora_fim && (dados.fim || dados.inicio) === dados.inicio && dados.hora_fim <= (dados.hora_inicio || '00:00')) { avisar('O término deve ser depois do início. Se passar da meia-noite, ajuste a data em Termina em.', 'erro'); return; }
    if (dados.fim && dados.inicio && dados.fim < dados.inicio) { avisar('O término não pode ser anterior ao início do encontro.', 'erro'); return; }
  }

  if (!cfgSecao.semSlug) {
    const fonte = cfgSecao.slugFonte || 'titulo';
    dados.slug = editando?.slug || slugDe(dados[fonte], 'registro');
  }

  // Miniatura e ponto de recorte vêm dos blocos de foto, não dos campos fixos.
  form.querySelectorAll('[data-upload][data-foco-col], [data-upload][data-mini-col]').forEach((bloco) => {
    const miniCol = bloco.dataset.miniCol;
    const focoCol = bloco.dataset.focoCol;
    if (miniCol) dados[miniCol] = bloco.querySelector('[data-mini]')?.value || null;
    if (focoCol) dados[focoCol] = bloco.querySelector('[data-foco]')?.value || null;
  });

  // campos obrigatórios que aceitam nulo no banco
  if (dados.uf) dados.uf = dados.uf.toUpperCase().slice(0, 2);

  if (dados.viagem_ativa && !dados.viagem_albuns?.length && !dados.viagem_trofeus?.length && !dados.distancia && !dados.video_arquivo && !dados.video_youtube && !dados.destinos_mapa?.length && !Object.values(dados.ficha_rota ?? {}).some(v => String(v).trim())) {
    avisar('Para a página da viagem reunir algo além do Diário, escolha um álbum ou lembrança, ou informe vídeo/percurso. Caso contrário, desmarque “Criar página desta viagem”.', 'erro'); return;
  }
  botao.disabled = true;
  botao.textContent = 'Salvando…';

  let id = editando?.id ?? null;
  let erro = null;

  if (editando) {
    const resposta = await supabase
      .from(cfgSecao.tabela)
      .update(dados)
      .eq('id', editando.id);
    erro = resposta.error;
  } else {
    const resposta = await supabase.from(cfgSecao.tabela).insert(dados).select('id').single();
    erro = resposta.error;
    id = resposta.data?.id ?? null;
  }

  if (erro) {
    botao.disabled = false;
    botao.textContent = 'Salvar';
    avisar(
      erro.code === '23505'
        ? 'Já existe um item com esse endereço (slug). Mude o título.'
        : /destinos_mapa|ficha_rota|fonte_url|presenca_casal|conferido_em|hora_inicio|hora_fim|viagem_ativa|viagem_albuns|viagem_trofeus/.test(String(erro.message))
          ? 'Os novos campos do cadastro precisam ser ativados no banco de dados pelo responsável. As alterações não foram salvas.'
          : `Não consegui salvar: ${erro.message}`,
      'erro'
    );
    return;
  }

  // filhos: apaga e grava de novo (mais simples de manter do que sincronizar)
  for (const [chave, def] of Object.entries(cfgSecao.filhos ?? {})) {
    const container =
      chave === 'fotos' ? document.querySelector('[data-fotos] [data-lista]') : null;
    const containerVideos =
      chave === 'videos' ? document.querySelector('[data-videos] [data-lista]') : null;

    if (chave === 'fotos' && container) {
      const linhas = [...container.querySelectorAll('.pn-foto-item')].map((linha, i) => ({
        [def.fk]: id,
        url: linha.dataset.url,
        legenda: linha.querySelector('[data-legenda]').value.trim() || null,
        vertical: Boolean(linha.querySelector('[data-eh-vertical]')?.checked),
        ordem: i + 1,
      }));
      await supabase.from(def.tabela).delete().eq(def.fk, id);
      if (linhas.length) {
        const { error } = await supabase.from(def.tabela).insert(linhas);
        if (error) avisar(`Salvei o álbum, mas as fotos falharam: ${error.message}`, 'erro');
      }
    }

    if (chave === 'videos' && containerVideos) {
      const linhas = [...containerVideos.querySelectorAll('.pn-video-item')]
        .map((linha, i) => ({
          [def.fk]: id,
          titulo: linha.querySelector('[data-v-titulo]').value.trim(),
          youtube: linha.querySelector('[data-v-youtube]').value.trim() || null,
          arquivo: linha.querySelector('[data-video-valor]').value.trim() || null,
          credito: linha.querySelector('[data-v-credito]').value.trim() || null,
          ordem: i + 1,
        }))
        .filter((l) => l.titulo);
      const { error } = await supabase.rpc('salvar_videos_album', {alvo:id, videos:linhas});
      if (error) {
        avisar(`O álbum foi salvo, mas a lista de vídeos não mudou: ${error.message}. Corrija e tente salvar novamente.`, 'erro');
        botao.disabled = false; botao.textContent = 'Salvar'; return;
      }
    }
  }

  botao.disabled = false;
  botao.textContent = 'Salvar';
  lista();
  // Aviso push: texto novo ou encontro que acabou de virar público.
  try {
    const ehNovo = !editando;
    const virouPublico = Boolean(editando && dados.publicado === true && editando.publicado === false);
    if (
      (ehNovo || virouPublico) &&
      dados.publicado !== false &&
      ['posts', 'encontros'].includes(cfgSecao.tabela)
    ) {
      const base = BASE;
      const noDiario = cfgSecao.tabela === 'posts';
      supabase.functions
        .invoke('push-avisar', {
          body: {
            titulo: noDiario ? 'Novo texto no diário' : `Encontro: ${dados.nome ?? ''}`.trim(),
            corpo: noDiario
              ? String(dados.titulo ?? '')
              : `${dados.cidade ?? ''}${dados.uf ? ` — ${dados.uf}` : ''}`.trim(),
            url: noDiario ? `${base}diario/` : `${base}encontros/`,
          },
        })
        .catch(() => {});
    }
  } catch { /* Aviso é extra: nunca derruba o salvamento. */ }
  if(publicacaoCf){await publicarSite('Salvo no banco. ');return;}
  avisar(
    publicacaoLigada === false
      ? 'Salvo! Ligue a publicação na hora no aviso do topo para o site atualizar agora.'
      : 'Salvo! O site publica sozinho em cerca de 1 minuto.'
  );
}

// ---------------------------------------------------------------- início

if (!supabase) {
  app.innerHTML = `<div class="pn-entrada"><div class="pn-entrada__caixa">
    <p class="pn-marca">Casal na Estrada<span>Painel do casal</span></p>
    <p class="pn-aviso">O painel está fora do ar no momento. Avise quem cuida do site
    que a gente resolve.</p>
    <a class="pn-btn" href="${BASE}">Voltar para o site</a>
  </div></div>`;
} else {
  const previasPrivadas = criarPreviaPrivada({ client: supabase, base: ENDERECO });
  const limparDados = () => {
    previasPrivadas.limpar();
    telaMfa.limpar();
    usuario = null;
    mfaAtivo = false;
    editando = null;
    publicacaoLigada = null;
    document.querySelectorAll('.pn-dialogo, .pn-visor, .pn-toast').forEach(el => el.remove());
  };
  const verificar = async () => {
    const { data, error } = await supabase.rpc('estado_acesso_painel');
    if (error) return { data: false, error };
    return {
      data: data?.autorizado === true && data?.mfa_necessario === false,
      mfa: data?.autorizado === true && data?.mfa_necessario === true,
      mfaAtivo: data?.mfa_ativo === true,
    };
  };
  const retomar = async () => {
    if (inatividade.expirada) return;
    const rodada = eventoAtual;
    const { data, error } = await supabase.auth.getSession();
    if (rodada !== eventoAtual || inatividade.expirada) return;
    if (error) { semAcesso('conexao'); return; }
    controle.atualizar(data.session);
  };
  const telaMfa = criarTelaMfa({
    app, client: supabase, voltar: retomar,
    concluido: () => retomar(),
    sair: () => supabase.auth.signOut(),
  });
  abrirSeguranca = () => {
    controle.invalidar();
    const ativo = mfaAtivo;
    limparDados();
    telaMfa.configurar(ativo);
  };
  const semAcesso = (motivo) => {
    limparDados();
    app.innerHTML = `<div class="pn-entrada"><div class="pn-entrada__caixa">
      <p class="pn-marca">Casal na Estrada<span>Painel do casal</span></p>
      <p class="pn-aviso">${motivo === 'permissao'
        ? 'Esta conta não tem autorização para administrar o site. Use a conta administradora combinada.'
        : 'Não consegui confirmar sua autorização. Confira a conexão e tente novamente. O painel permanece bloqueado.'}</p>
      <div class="pn-acoes">
        <button class="pn-btn" type="button" data-rever-acesso>Tentar novamente</button>
        <button class="pn-btn pn-btn--claro" type="button" data-trocar-conta>Sair / trocar conta</button>
      </div>
    </div></div>`;
    app.querySelector('[data-rever-acesso]').addEventListener('click', retomar);
    app.querySelector('[data-trocar-conta]').addEventListener('click', () => supabase.auth.signOut());
  };
  const controle = criarControleAcesso({
    verificar,
    aguardando: (conta) => {
      if (usuario?.id === conta.id && document.querySelector('.pn-topo')) return;
      limparDados();
      app.innerHTML = '<p class="pn-carregando">Conferindo autorização…</p>';
    },
    permitido: (conta, resultado) => {
      if (!inatividade.verificar()) return;
      telaMfa.limpar();
      usuario = conta;
      previasPrivadas.ativar();
      mfaAtivo = resultado.mfaAtivo;
      if (!document.querySelector('.pn-topo')) telaPainel();
      else document.getElementById('pn-seguranca').textContent = mfaAtivo ? '2FA ativo' : 'Ativar 2FA';
    },
    segundoFator: () => {
      if (!inatividade.verificar()) return;
      limparDados();
      telaMfa.desafio();
    },
    negado: semAcesso,
    saiu: () => {
      limparDados();
      telaEntrada(saidaPorInatividade
        ? 'Sua sessão foi encerrada por inatividade. Entre novamente para continuar.'
        : 'Entre com uma conta administradora autorizada.');
    },
  });
  let eventoAtual = 0;
  let saidaPorInatividade = false;
  let encerrando = false;
  const encerrarPorInatividade = async () => {
    if (encerrando) return;
    saidaPorInatividade = true;
    controle.invalidar(); eventoAtual += 1;
    limparDados();
    app.innerHTML = `<div class="pn-entrada"><div class="pn-entrada__caixa">
      <p class="pn-marca">Casal na Estrada<span>Painel bloqueado</span></p>
      <p class="pn-aviso" data-saida-status>Seu painel foi bloqueado por inatividade. Encerrando a sessão…</p>
      <button class="pn-btn" type="button" data-repetir-saida disabled>Tentar encerrar sessão</button>
    </div></div>`;
    const repetir = app.querySelector('[data-repetir-saida]');
    repetir.addEventListener('click', encerrarPorInatividade);
    encerrando = true;
    try {
      // Revoga a sessão deste navegador, não desconecta todos os dispositivos.
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
      // O evento SIGNED_OUT limpa as outras abas e mostra a entrada.
    } catch {
      if (inatividade.expirada && repetir.isConnected) {
        app.querySelector('[data-saida-status]').textContent = 'O painel está bloqueado. Não consegui concluir a saída no servidor. Conecte-se à internet e tente novamente.';
        repetir.disabled = false;
        if (!document.hidden) repetir.focus();
      }
    } finally { encerrando = false; }
  };
  let armazenamento = null;
  try { armazenamento = window.localStorage; } catch { /* Modo restrito: relógio em memória. */ }
  const avisoInatividade = criarAvisoInatividade({
    continuar: () => inatividade.atividade(true),
    sair: () => inatividade.encerrar(),
  });
  const inatividade = criarRelogioInatividade({
    armazenamento,
    avisar: restante => avisoInatividade.mostrar(restante),
    ocultarAviso: () => avisoInatividade.ocultar(),
    expirar: encerrarPorInatividade,
  });
  const atividadeHumana = ev => {
    // Conferir o prazo antes da ação: timers podem atrasar com a aba suspensa.
    inatividade.verificar();
    if (inatividade.expirada) {
      // Permitir somente a tentativa explícita de concluir o logout.
      if (ev.target instanceof Element && ev.target.closest('[data-repetir-saida]')) return;
      if (ev.cancelable) ev.preventDefault();
      ev.stopImmediatePropagation(); return;
    }
    if (!ev.isTrusted || document.hidden) return;
    if (ev.target instanceof Element && ev.target.closest('[data-aviso-inatividade]')) return;
    if (inatividade.emAviso) {
      if (ev.cancelable) ev.preventDefault();
      ev.stopImmediatePropagation(); return;
    }
    inatividade.atividade();
  };
  for (const tipo of ['pointerdown', 'keydown', 'scroll', 'touchstart']) {
    document.addEventListener(tipo, atividadeHumana, { capture: true });
  }
  const conferirPrazo = () => inatividade.verificar();
  document.addEventListener('visibilitychange', conferirPrazo);
  window.addEventListener('focus', conferirPrazo);
  window.addEventListener('pageshow', conferirPrazo);
  window.addEventListener('storage', ev => { if (ev.key === inatividade.chave) inatividade.verificar(); });
  window.addEventListener('online', () => { if (inatividade.expirada) encerrarPorInatividade(); });
  window.setInterval(conferirPrazo, 1000);

  // O Supabase emite INITIAL_SESSION. Não chamar RPC dentro do callback
  // síncrono do Auth: isso pode disputar o lock de refresh da sessão.
  supabase.auth.onAuthStateChange((_evento, sessao) => {
    if (_evento === 'TOKEN_REFRESHED' && document.querySelector('.pn-mfa')) { inatividade.verificar(); return; }
    controle.invalidar();
    const rodada = ++eventoAtual;
    if (!sessao) { inatividade.parar(); controle.atualizar(null); return; }
    if (!inatividade.iniciar(identificadorSessao(sessao))) return;
    saidaPorInatividade = false;
    setTimeout(() => {
      if (rodada === eventoAtual) controle.atualizar(sessao);
    }, 0);
  });
  // Revalidar ao voltar à aba e periodicamente: uma revogação também deve
  // retirar a interface, além do bloqueio imediato já imposto pelo banco.
  const reverAcesso = async () => {
    if (!inatividade.verificar() || document.hidden || !usuario) return;
    const rodada = eventoAtual;
    const { data, error } = await supabase.auth.getSession();
    if (rodada !== eventoAtual) return;
    if (error) { controle.invalidar(); semAcesso('conexao'); return; }
    controle.atualizar(data.session);
  };
  document.addEventListener('visibilitychange', reverAcesso);
  window.setInterval(reverAcesso, 5 * 60 * 1000);
}
