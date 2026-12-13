/**
 * Criador — o fluxo principal do ForjaPack.
 *
 *  1) Configurar: edição → versão → loader (só Java) → descrição.
 *  2) Plano: a IA (ou o planejador automático) sugere mods/addons e o conteúdo novo;
 *     o usuário aprova, remove, troca e edita cada item.
 *  3) Gerar e baixar: gera os arquivos, valida tudo e exporta (.mrpack, .zip, .mcaddon…).
 *
 * Parâmetros da URL: ?id=<pack salvo>  ·  ?exemplo=<índice de EXAMPLE_PACKS>  ·  ?edicao=java|bedrock
 */
import { icon } from '../ui/icons.js';
import { esc, safeUrl, fmtCompact, fmtBytes, toast, openModal, confirmDialog, downloadBlob, debounce } from '../ui/dom.js';
import { getJavaVersions, looksLikeJavaVersion, getJavaLoaders, getBedrockVersions } from '../services/versions.js';
import { parseBedrockVersion, compareVersions, BEDROCK_MIN_CUSTOM_CONTENT } from '../data/bedrock-data.js';
import { EXAMPLE_PACKS, DESCRIPTION_HINTS, DESCRIPTION_CHIPS } from '../data/examples.js';
import {
  createPlan, planSteps, addProjectToPlan, checkIntegrity, revalidatePlan, pruneOrphanDependencies, LOADER_NAMES,
  searchTermsFor,
} from '../services/planner.js';
import { checkLink, titleFromUrl, makeLinkEntry, sourceLabel, mcpedlSearchUrl, modrinthSlugFromUrl, siteName } from '../services/links.js';
import { getProjects } from '../services/modrinth.js';
import { isAiConfigured, aiLabel } from '../services/ai.js';
import { hasCurseForge } from '../services/curseforge.js';
import { sanitizeCustom, slugId } from '../services/sanitize.js';
import { ABILITIES, ITEM_STYLES, BLOCK_STYLES, MOB_MODELS, THEMES, GENERIC_THEME } from '../data/themes.js';
import {
  ITEM_KIND_PT, ITEM_STYLE_PT, BLOCK_STYLE_PT, MOB_MODEL_PT, BEHAVIOR_PT, SIZE_PT, SPAWN_PT, LOADER_DESC, optionsHtml,
} from '../data/labels.js';
import { getPack, savePack, newId, getSettings, saveSettings } from '../state/storage.js';
import { buildPack, fileTree, effectiveCustom } from '../generators/index.js';
import { parseJsonDetailed } from '../generators/validate.js';
import { recipeText } from '../generators/bedrock-script.js';
import { refName } from '../data/vanilla.js';
import { exportOptions, runExport } from '../exporters/index.js';
import { itemThumb, blockThumb, mobThumb } from '../ui/thumbs.js';
import { openModSearch } from '../ui/mod-search.js';

const MIN_DESC = 10;
const MAX_DESC = 2000;
const LIMITS = { items: 24, blocks: 12, mobs: 8 };

/* ------------------------------------------------------------------ */
/* Entrada                                                             */
/* ------------------------------------------------------------------ */

export async function render(el, params) {
  const ctx = {
    el,
    pack: null,
    build: null,
    abort: null,
    alive: true,
    timers: [],
    urls: [],
    tab: 'mods',
    bundleTab: null,
    openFile: null,
    versionToken: 0,
    loaderToken: 0,
    form: blankForm(),
  };
  el.innerHTML = `
    <div class="page-head">
      <h1>Criar pack</h1>
      <p>Escolha a edição e a versão, descreva o que você quer e o ForjaPack monta um plano. Você revisa, ajusta e baixa o pack pronto.</p>
    </div>
    <nav class="stepper" aria-label="Etapas" data-stepper></nav>
    <div data-view></div>`;
  ctx.view = el.querySelector('[data-view]');
  ctx.stepperEl = el.querySelector('[data-stepper]');

  if (params.id) {
    const pack = await getPack(params.id);
    if (!ctx.alive) return undefined;
    if (!pack) {
      toast('Pack não encontrado. Ele pode ter sido apagado.', 'warn');
      showForm(ctx);
    } else {
      ctx.pack = pack;
      ctx.form = formFromPack(pack);
      if (pack.status === 'built' && params.etapa !== 'plano') await showResult(ctx);
      else if (pack.plan) showPlan(ctx);
      else showForm(ctx);
    }
  } else {
    const ex = params.exemplo != null ? EXAMPLE_PACKS[Number(params.exemplo)] : null;
    if (ex) {
      const bv = ex.edition === 'bedrock' ? parseBedrockVersion(ex.version) : null;
      ctx.form = {
        ...blankForm(),
        edition: ex.edition,
        version: bv ? bv.engine : ex.version,
        versionName: bv ? bv.name : ex.version,
        loader: ex.loader || null,
        description: ex.description,
        name: ex.name,
      };
    } else if (params.edicao === 'java' || params.edicao === 'bedrock') {
      ctx.form.edition = params.edicao;
    }
    showForm(ctx);
  }

  return () => {
    ctx.alive = false;
    ctx.abort?.abort();
    ctx.timers.forEach((t) => clearInterval(t));
    ctx.urls.forEach((u) => URL.revokeObjectURL(u));
  };
}

function blankForm() {
  return {
    edition: null,
    version: '',
    versionName: '',
    customVersion: false,
    versionText: '',
    loader: null,
    loaderVersion: null,
    showSnapshots: Boolean(getSettings().showSnapshots),
    description: '',
    name: '',
  };
}

function formFromPack(pack) {
  return {
    ...blankForm(),
    edition: pack.edition,
    version: pack.version,
    versionName: pack.versionName || pack.version,
    loader: pack.loader || null,
    loaderVersion: pack.loaderVersion || null,
    description: pack.description || '',
    name: pack.name || '',
  };
}

/** Dados de edição/versão/loader usados pelo planejador e pelas buscas. */
function packInput(pack) {
  return {
    edition: pack.edition,
    version: pack.version,
    versionName: pack.versionName || pack.version,
    loader: pack.loader,
    loaderVersion: pack.loaderVersion,
    description: pack.description,
    name: pack.name,
  };
}

function editionText(p) {
  return p.edition === 'java'
    ? `Java ${p.version}${p.loader ? ` · ${LOADER_NAMES[p.loader]}` : ''}`
    : `Bedrock ${p.versionName || p.version}`;
}

function packTags(p) {
  return `<span class="tag ${p.edition === 'java' ? 'tag--java' : 'tag--bedrock'}">${icon(p.edition === 'java' ? 'monitor' : 'phone')} ${esc(editionText(p))}</span>`;
}

function setStep(ctx, current) {
  const steps = ['Configurar', 'Plano', 'Gerar e baixar'];
  ctx.stepperEl.innerHTML = steps.map((s, i) => `
    ${i ? `<span class="stepper__sep ${i <= current ? 'is-done' : ''}"></span>` : ''}
    <span class="stepper__item ${i < current ? 'is-done' : i === current ? 'is-current' : ''}" ${i === current ? 'aria-current="step"' : ''}>
      <span class="n">${i < current ? icon('check') : i + 1}</span>${s}
    </span>`).join('');
}

/** Salva o pack atual sem trocar o objeto em memória (os botões já desenhados continuam valendo). */
async function persist(ctx) {
  const saved = await savePack(ctx.pack);
  ctx.pack.updatedAt = saved.updatedAt;
  ctx.pack.createdAt = saved.createdAt;
  return ctx.pack;
}

/* ------------------------------------------------------------------ */
/* 1) Formulário                                                       */
/* ------------------------------------------------------------------ */

function editionBtn(f, id, ic, title, sub) {
  const sel = f.edition === id;
  return `
    <button type="button" class="edition-btn ${sel ? 'is-selected' : ''}" data-edition="${id}" role="radio" aria-checked="${sel}">
      <span class="ed-ic">${icon(ic)}</span>
      <span><strong>${title}</strong><span class="sub">${sub}</span></span>
      <span class="check-mark" aria-hidden="true">${icon('check')}</span>
    </button>`;
}

function formProblem(f) {
  if (!f.edition) return 'Escolha a edição: Java ou Bedrock / PE.';
  if (!f.version) return f.customVersion ? 'Digite uma versão válida.' : 'Escolha a versão.';
  if (f.edition === 'java' && !f.loader) return 'Escolha o loader (Forge, NeoForge ou Fabric).';
  if (f.description.trim().length < MIN_DESC) return `Descreva o pack (pelo menos ${MIN_DESC} letras).`;
  return null;
}

function showForm(ctx) {
  setStep(ctx, 0);
  const f = ctx.form;
  const ai = isAiConfigured();
  ctx.view.innerHTML = `
    <form class="creator" novalidate data-form>
      <section class="card" aria-labelledby="st-ed">
        <div class="step-title"><span class="step-num">1</span><h2 id="st-ed">Edição</h2><span class="req">obrigatório</span></div>
        <div class="edition-picker" role="radiogroup" aria-labelledby="st-ed">
          ${editionBtn(f, 'java', 'monitor', 'Java', 'PC (Windows, Mac, Linux) · mods Forge, NeoForge e Fabric')}
          ${editionBtn(f, 'bedrock', 'phone', 'Bedrock / PE', 'Celular, tablet, Windows e consoles · addons')}
        </div>
      </section>

      <section class="card" aria-labelledby="st-ver">
        <div class="step-title"><span class="step-num">2</span><h2 id="st-ver">Versão</h2><span class="req">obrigatório</span></div>
        <div data-version-body></div>
      </section>

      <section class="card hidden" data-sec-loader aria-labelledby="st-load">
        <div class="step-title"><span class="step-num">3</span><h2 id="st-load">Loader</h2><span class="req">obrigatório no Java</span></div>
        <div data-loader-body></div>
      </section>

      <section class="card" aria-labelledby="st-desc">
        <div class="step-title"><span class="step-num" data-desc-num>4</span><h2 id="st-desc">Descrição</h2><span class="req">obrigatório</span></div>
        <div class="stack">
          <div class="field">
            <label for="fp-desc">Descreva o pack que você quer</label>
            <div class="desc-wrap">
              <textarea id="fp-desc" class="textarea" maxlength="${MAX_DESC}" rows="6" placeholder="${esc(DESCRIPTION_HINTS[0])}">${esc(f.description)}</textarea>
              <span class="counter" data-counter>0/${MAX_DESC}</span>
            </div>
            <span class="hint">Conte o tema, as criaturas e itens que imagina, se precisa ser leve (celular/PC fraco), se quer shaders e mais ou menos quantos mods.</span>
          </div>
          <div class="chips" data-chips aria-label="Ideias rápidas">
            ${DESCRIPTION_CHIPS.map((c, i) => `<button type="button" class="chip" data-chip="${i}">${esc(c.label)}</button>`).join('')}
          </div>
          <div class="field">
            <label for="fp-name">Nome do pack <span class="muted">(opcional)</span></label>
            <input id="fp-name" class="input" maxlength="60" placeholder="Deixe em branco para o ForjaPack sugerir" value="${esc(f.name)}">
          </div>
        </div>
      </section>

      <div class="card card--tight">
        <div class="generate-bar">
          <div class="stack" style="gap:4px">
            <span class="why" data-why></span>
            <span class="hint">${ai
    ? `${icon('sparkles')} O plano será feito pela IA: <b>${esc(aiLabel())}</b>.`
    : `Sem chave de IA, o planejador automático monta o plano pelos temas da descrição. <a href="#/config">Configurar IA</a>`}</span>
          </div>
          <button class="btn btn--primary btn--lg" type="submit" data-generate>${icon('sparkles')} Gerar plano do pack</button>
        </div>
      </div>
    </form>`;

  const form = ctx.view.querySelector('[data-form]');
  const desc = form.querySelector('#fp-desc');
  const counter = form.querySelector('[data-counter]');
  const nameInput = form.querySelector('#fp-name');

  const updateCounter = () => { counter.textContent = `${desc.value.length}/${MAX_DESC}`; };
  updateCounter();

  form.querySelectorAll('[data-edition]').forEach((b) => b.addEventListener('click', () => {
    if (f.edition === b.dataset.edition) return;
    f.edition = b.dataset.edition;
    f.version = '';
    f.versionName = '';
    f.customVersion = false;
    f.versionText = '';
    f.loader = null;
    f.loaderVersion = null;
    form.querySelectorAll('[data-edition]').forEach((x) => {
      x.classList.toggle('is-selected', x === b);
      x.setAttribute('aria-checked', String(x === b));
    });
    renderVersion(ctx);
  }));

  desc.addEventListener('input', () => {
    f.description = desc.value;
    updateCounter();
    updateWhy(ctx);
  });
  nameInput.addEventListener('input', () => { f.name = nameInput.value; });

  form.querySelector('[data-chips]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-chip]');
    if (!b) return;
    const chip = DESCRIPTION_CHIPS[Number(b.dataset.chip)];
    const cur = desc.value.trim();
    desc.value = cur ? `${cur.replace(/[.,;]+$/, '')}, ${chip.text}` : `Quero um pack de ${chip.text}`;
    b.classList.add('is-selected');
    desc.dispatchEvent(new Event('input'));
    desc.focus();
  });

  // Dicas que se revezam no campo vazio.
  let hintIdx = 0;
  ctx.timers.push(setInterval(() => {
    if (desc.value || document.activeElement === desc) return;
    hintIdx = (hintIdx + 1) % DESCRIPTION_HINTS.length;
    desc.placeholder = DESCRIPTION_HINTS[hintIdx];
  }, 4500));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const problem = formProblem(f);
    if (problem) {
      toast(problem, 'warn');
      return;
    }
    startPlanning(ctx);
  });

  updateWhy(ctx);
  renderVersion(ctx);
}

function updateWhy(ctx) {
  const f = ctx.form;
  const why = ctx.view.querySelector('[data-why]');
  const btn = ctx.view.querySelector('[data-generate]');
  if (!why || !btn) return;
  const problem = formProblem(f);
  why.innerHTML = problem
    ? `${icon('info')} ${esc(problem)}`
    : `${icon('check')} Tudo pronto: <b>${esc(editionText(f))}</b>`;
  btn.disabled = Boolean(problem);
}

async function renderVersion(ctx) {
  const f = ctx.form;
  const body = ctx.view.querySelector('[data-version-body]');
  if (!body) return;
  const my = ++ctx.versionToken;
  if (!f.edition) {
    body.innerHTML = '<p class="muted">Escolha a edição primeiro — a lista de versões muda conforme a edição.</p>';
    renderLoader(ctx);
    updateWhy(ctx);
    return;
  }
  const java = f.edition === 'java';
  let options;
  let source;
  if (java) {
    body.innerHTML = '<div class="row"><span class="spinner" style="margin:0;width:22px;height:22px"></span><span class="muted">Carregando as versões oficiais do Minecraft Java…</span></div>';
    const r = await getJavaVersions();
    if (my !== ctx.versionToken || !ctx.alive) return;
    options = r.versions
      .filter((v) => f.showSnapshots || v.type === 'release')
      .map((v) => ({ value: v.id, label: v.type === 'release' ? v.id : `${v.id} (snapshot)` }));
    source = `Versões oficiais via ${r.source}, da mais nova para a mais antiga.`;
  } else {
    options = getBedrockVersions().map((v) => ({ value: v.engine, label: v.name === v.engine ? v.name : `${v.name}  (motor ${v.engine})`, name: v.name }));
    source = 'Lista mantida pelo ForjaPack (versões estáveis), da mais nova para a mais antiga.';
  }

  // Versão vinda de um pack/exemplo que não está na lista: vira "digitada".
  if (f.version && !f.customVersion && !options.some((o) => o.value === f.version)) {
    f.customVersion = true;
    f.versionText = f.versionName || f.version;
  }
  if (!f.version && !f.customVersion && options.length) {
    f.version = options[0].value;
    f.versionName = options[0].name || options[0].value;
  }

  body.innerHTML = `
    <div class="version-row">
      <div class="field">
        <label for="fp-version">Versão do Minecraft ${java ? 'Java' : 'Bedrock'}</label>
        <select id="fp-version" class="select">
          ${options.map((o) => `<option value="${esc(o.value)}" ${!f.customVersion && o.value === f.version ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
          <option value="__custom" ${f.customVersion ? 'selected' : ''}>✏️ Digitar versão…</option>
        </select>
      </div>
      ${java ? `<label class="check"><input type="checkbox" data-snap ${f.showSnapshots ? 'checked' : ''}> Mostrar snapshots</label>` : ''}
    </div>
    <div class="field ${f.customVersion ? '' : 'hidden'}" data-custom-wrap style="margin-top:var(--gap-3)">
      <label for="fp-version-text">Digite a versão</label>
      <input id="fp-version-text" class="input" autocomplete="off" inputmode="decimal" placeholder="${java ? 'Ex.: 1.20.1' : 'Ex.: 1.21.50 ou 26.10'}" value="${esc(f.versionText)}">
      <span class="hint" data-custom-hint></span>
    </div>
    <p class="hint" style="margin:8px 0 0">${esc(source)}</p>
    <div data-version-alert style="margin-top:var(--gap-3)"></div>`;

  const sel = body.querySelector('#fp-version');
  const wrap = body.querySelector('[data-custom-wrap]');
  const text = body.querySelector('#fp-version-text');
  const hint = body.querySelector('[data-custom-hint]');

  const applyCustom = () => {
    const t = text.value.trim();
    f.versionText = t;
    let ok = false;
    if (java) {
      ok = looksLikeJavaVersion(t);
      f.version = ok ? t : '';
      f.versionName = f.version;
      hint.textContent = !t ? 'Formato: 1.20.1, 1.21 ou 26.4.' : ok
        ? (options.some((o) => o.value === t) ? 'Versão reconhecida.' : 'Essa versão não está na lista oficial carregada — confira se digitou certo.')
        : 'Isso não parece uma versão do Java (ex.: 1.20.1).';
    } else {
      const v = parseBedrockVersion(t);
      ok = Boolean(v);
      f.version = v ? v.engine : '';
      f.versionName = v ? v.name : '';
      hint.textContent = !t ? 'Formato: 1.21.50 ou 26.10.' : v
        ? `Motor ${v.engine}${getBedrockVersions().some((x) => x.engine === v.engine) ? '' : ' — fora da lista: uso os módulos de script da versão conhecida mais próxima.'}`
        : 'Isso não parece uma versão do Bedrock (ex.: 1.21.50 ou 26.10).';
    }
    text.classList.toggle('is-invalid', Boolean(t) && !ok);
  };

  sel.addEventListener('change', () => {
    if (sel.value === '__custom') {
      f.customVersion = true;
      wrap.classList.remove('hidden');
      applyCustom();
      text.focus();
    } else {
      f.customVersion = false;
      wrap.classList.add('hidden');
      f.version = sel.value;
      f.versionName = options.find((o) => o.value === sel.value)?.name || sel.value;
    }
    versionChanged(ctx);
  });
  text.addEventListener('input', debounce(() => { applyCustom(); versionChanged(ctx); }, 350));
  body.querySelector('[data-snap]')?.addEventListener('change', (e) => {
    f.showSnapshots = e.target.checked;
    saveSettings({ showSnapshots: f.showSnapshots });
    renderVersion(ctx);
  });
  if (f.customVersion) applyCustom();
  versionChanged(ctx);
}

function versionChanged(ctx) {
  const f = ctx.form;
  const box = ctx.view.querySelector('[data-version-alert]');
  if (box) {
    let msg = '';
    if (f.edition === 'bedrock' && f.version && compareVersions(f.version, BEDROCK_MIN_CUSTOM_CONTENT) < 0) {
      msg = `No Bedrock abaixo do ${BEDROCK_MIN_CUSTOM_CONTENT}, itens, blocos e criaturas criados do zero não funcionam no formato atual. O pack terá só os addons prontos — escolha uma versão mais nova para ter conteúdo novo.`;
    } else if (f.edition === 'java' && f.version && /^1\.(\d|1[0-2])(\.|$)/.test(f.version)) {
      msg = 'Antes do Java 1.13 não existem datapacks: o pack terá só os mods (sem itens e criaturas criados do zero).';
    }
    box.innerHTML = msg ? `<div class="alert alert--warn">${icon('alert')}<div><p>${esc(msg)}</p></div></div>` : '';
  }
  renderLoader(ctx);
  updateWhy(ctx);
}

async function renderLoader(ctx) {
  const f = ctx.form;
  const sec = ctx.view.querySelector('[data-sec-loader]');
  const num = ctx.view.querySelector('[data-desc-num]');
  if (!sec) return;
  const java = f.edition === 'java';
  sec.classList.toggle('hidden', !java);
  if (num) num.textContent = java || !f.edition ? '4' : '3';
  const my = ++ctx.loaderToken;
  if (!java) {
    f.loader = null;
    f.loaderVersion = null;
    return;
  }
  const body = sec.querySelector('[data-loader-body]');
  if (!f.version) {
    body.innerHTML = '<p class="muted">Escolha a versão para ver quais loaders existem para ela.</p>';
    return;
  }
  const wanted = f.loader;
  f.loaderVersion = null;
  updateWhy(ctx);
  body.innerHTML = `<div class="row"><span class="spinner" style="margin:0;width:22px;height:22px"></span><span class="muted">Verificando quais loaders existem para o ${esc(f.version)}…</span></div>`;
  const info = await getJavaLoaders(f.version);
  if (my !== ctx.loaderToken || !ctx.alive) return;
  const keys = ['forge', 'neoforge', 'fabric'];
  const avail = keys.filter((k) => info[k].available);
  f.loader = avail.includes(wanted) ? wanted : (avail[0] || null);
  f.loaderVersion = f.loader ? info[f.loader].version : null;
  const missing = keys.filter((k) => !info[k].available).map((k) => LOADER_NAMES[k]);

  body.innerHTML = avail.length ? `
    <div class="loader-picker" role="radiogroup" aria-label="Loader">
      ${avail.map((k) => `
        <button type="button" class="loader-btn ${f.loader === k ? 'is-selected' : ''}" data-loader="${k}" role="radio" aria-checked="${f.loader === k}">
          <strong>${LOADER_NAMES[k]}</strong>
          <small class="mono">${esc(info[k].version)}</small>
          <small>${esc(LOADER_DESC[k])}</small>
        </button>`).join('')}
    </div>
    ${missing.length ? `<p class="hint" style="margin:8px 0 0">${missing.join(' e ')} não ${missing.length > 1 ? 'têm' : 'tem'} versão para o Minecraft ${esc(f.version)}.</p>` : ''}
    ${info.approximate ? '<p class="hint" style="margin:4px 0 0">Sem conexão com os servidores dos loaders: usei a tabela interna do ForjaPack.</p>' : ''}`
    : `<div class="alert alert--warn">${icon('alert')}<div><p>Nenhum loader (Forge, NeoForge ou Fabric) tem versão para o Minecraft ${esc(f.version)}. Escolha outra versão.</p></div></div>`;

  body.querySelectorAll('[data-loader]').forEach((b) => b.addEventListener('click', () => {
    f.loader = b.dataset.loader;
    f.loaderVersion = info[f.loader].version;
    body.querySelectorAll('[data-loader]').forEach((x) => {
      x.classList.toggle('is-selected', x === b);
      x.setAttribute('aria-checked', String(x === b));
    });
    updateWhy(ctx);
  }));
  updateWhy(ctx);
}

/* ------------------------------------------------------------------ */
/* Planejamento (barra de progresso)                                    */
/* ------------------------------------------------------------------ */

async function startPlanning(ctx, input = null) {
  const f = ctx.form;
  const planInput = input || {
    edition: f.edition,
    version: f.version,
    versionName: f.versionName || f.version,
    loader: f.edition === 'java' ? f.loader : null,
    loaderVersion: f.edition === 'java' ? f.loaderVersion : null,
    description: f.description.trim(),
    name: f.name.trim(),
  };
  setStep(ctx, 1);
  const steps = planSteps(planInput.edition, isAiConfigured());
  ctx.view.innerHTML = `
    <div class="card">
      <div class="card__head">
        <h2>Montando o plano do pack…</h2>
        ${packTags(planInput)}
      </div>
      <div class="progress" role="progressbar" aria-label="Progresso do plano" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="progress__bar" style="width:3%"></div></div>
      <ol class="steps-list">
        ${steps.map((s) => `<li data-step="${s.id}"><span class="dot"></span><span>${esc(s.label)} <small class="muted" data-detail></small></span></li>`).join('')}
      </ol>
      <div data-plan-error></div>
      <div class="row row--end" style="margin-top:var(--gap-4)"><button class="btn btn--ghost" data-cancel>Cancelar</button></div>
    </div>`;
  const bar = ctx.view.querySelector('.progress__bar');
  const prog = ctx.view.querySelector('.progress');
  const ac = new AbortController();
  ctx.abort = ac;
  const done = new Set();
  let current = null;

  const onStep = (id, state, detail) => {
    if (!ctx.alive || ac.signal.aborted) return;
    const li = ctx.view.querySelector(`[data-step="${id}"]`);
    if (!li) return;
    li.classList.toggle('is-active', state === 'active');
    li.classList.toggle('is-done', state === 'done');
    li.classList.toggle('is-error', state === 'error');
    li.querySelector('.dot').innerHTML = state === 'done' ? icon('check') : state === 'error' ? icon('x') : '';
    if (detail !== undefined) li.querySelector('[data-detail]').textContent = detail ? `— ${detail}` : '';
    if (state === 'done') done.add(id);
    if (state === 'active') current = id;
    const pct = Math.round(((done.size + (state === 'active' ? 0.4 : 0)) / steps.length) * 100);
    bar.style.width = `${Math.max(3, Math.min(100, pct))}%`;
    prog.setAttribute('aria-valuenow', String(pct));
  };

  ctx.view.querySelector('[data-cancel]').addEventListener('click', () => {
    ac.abort();
    if (ctx.pack?.plan && input) showPlan(ctx);
    else showForm(ctx);
  });

  try {
    const plan = await createPlan(planInput, { onStep, signal: ac.signal });
    if (!ctx.alive || ac.signal.aborted) return;
    const prev = ctx.pack;
    const sameEdition = prev && prev.edition === planInput.edition;
    const pack = {
      ...(prev || {}),
      id: prev?.id || newId(),
      name: plan.name,
      edition: planInput.edition,
      version: planInput.version,
      versionName: planInput.versionName,
      loader: planInput.loader,
      loaderVersion: planInput.loaderVersion,
      description: planInput.description,
      author: getSettings().author || prev?.author || '',
      plan,
      status: 'plan',
      build: prev?.build || 0,
      overrides: {},
      textures: sameEdition ? (prev.textures || {}) : {},
    };
    // Mantém o namespace e os UUIDs do pack antigo: o jogo trata como atualização do mesmo pack.
    if (sameEdition && prev.plan?.namespace) plan.namespace = prev.plan.namespace;
    if (!sameEdition) delete pack.uuids;
    ctx.pack = await savePack(pack);
    if (!ctx.alive) return;
    history.replaceState(null, '', `#/criar?id=${encodeURIComponent(ctx.pack.id)}`);
    ctx.tab = 'mods';
    showPlan(ctx);
    toast('Plano pronto! Revise, remova ou troque o que quiser.');
  } catch (err) {
    if (!ctx.alive || ac.signal.aborted) return;
    console.error(err);
    if (current) onStep(current, 'error');
    const box = ctx.view.querySelector('[data-plan-error]');
    box.innerHTML = `
      <div class="alert alert--danger" style="margin-top:var(--gap-4)">${icon('alert')}
        <div><p><b>Não foi possível montar o plano.</b> ${esc(err.message || String(err))}</p>
        <div class="row"><button class="btn btn--sm btn--primary" data-retry>${icon('refresh')} Tentar de novo</button><button class="btn btn--sm btn--ghost" data-back>Voltar</button></div></div>
      </div>`;
    box.querySelector('[data-retry]').addEventListener('click', () => startPlanning(ctx, planInput));
    box.querySelector('[data-back]').addEventListener('click', () => (ctx.pack?.plan && input ? showPlan(ctx) : showForm(ctx)));
  }
}

/* ------------------------------------------------------------------ */
/* 2) Plano                                                            */
/* ------------------------------------------------------------------ */

function showPlan(ctx) {
  setStep(ctx, 1);
  const { pack } = ctx;
  const plan = pack.plan;
  ctx.view.innerHTML = `
    <div class="card">
      <div class="plan-head">
        <div class="grow">
          <input class="plan-title-input" data-name value="${esc(pack.name)}" maxlength="60" aria-label="Nome do pack">
          <div class="row" style="gap:6px;margin-top:6px">
            ${packTags(pack)}
            <span class="tag tag--info">${plan.source === 'ia' ? `${icon('sparkles')} Plano da IA` : `${icon('wand')} Planejador automático`}</span>
            ${plan.lightweight ? '<span class="tag">Leve</span>' : ''}
            ${plan.wantsShaders ? '<span class="tag">Shaders</span>' : ''}
          </div>
          <p class="plan-summary">${esc(plan.summary)}</p>
        </div>
        <div class="row">
          <button class="btn btn--ghost btn--sm" data-back>${icon('edit')} Mudar descrição</button>
          <button class="btn btn--ghost btn--sm" data-redo>${icon('refresh')} Refazer plano</button>
        </div>
      </div>
      <div class="plan-stats" data-stats></div>
      <div class="stack" data-alerts></div>
      <div class="tabs" role="tablist" data-tabs style="margin-top:var(--gap-4)"></div>
      <div data-tab-body style="margin-top:var(--gap-4)"></div>
      <div class="sticky-actions">
        <span class="grow hint" data-approve-why style="align-self:center"></span>
        <button class="btn btn--primary btn--lg" data-approve>${icon('check')} Aprovar e gerar pack</button>
      </div>
    </div>`;

  const nameInput = ctx.view.querySelector('[data-name]');
  const saveName = debounce(() => persist(ctx), 500);
  nameInput.addEventListener('input', () => {
    pack.name = nameInput.value.trim() || plan.name;
    saveName();
  });
  ctx.view.querySelector('[data-back]').addEventListener('click', () => {
    ctx.form = formFromPack(ctx.pack);
    showForm(ctx);
  });
  ctx.view.querySelector('[data-redo]').addEventListener('click', async () => {
    const ok = await confirmDialog('Refazer o plano?', 'O ForjaPack vai montar um plano novo com a mesma descrição. As mudanças que você fez neste plano serão perdidas.', 'Refazer');
    if (ok) startPlanning(ctx, packInput(ctx.pack));
  });
  ctx.view.querySelector('[data-approve]').addEventListener('click', () => approve(ctx));
  ctx.view.querySelector('[data-tabs]').addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]');
    if (!t) return;
    ctx.tab = t.dataset.tab;
    refreshPlan(ctx);
  });
  refreshPlan(ctx);
}

/** Redesenha as partes do plano que mudam (estatísticas, alertas, abas). */
function refreshPlan(ctx) {
  const { pack } = ctx;
  const plan = pack.plan;
  const java = pack.edition === 'java';
  const approved = plan.mods.filter((m) => m.status === 'approved');
  const deps = approved.filter((m) => m.auto === 'dependency');
  const eff = effectiveCustom(plan.custom);
  const created = eff.items.length + eff.blocks.length + eff.mobs.length;
  const stats = java
    ? [[approved.length - deps.length, 'mods escolhidos'], [deps.length, 'dependências'], [created, 'criações novas'], [eff.recipes.filter((r) => !r.bedrockOnly).length, 'receitas']]
    : [[approved.length, 'addons prontos'], [eff.items.length, 'itens novos'], [eff.blocks.length, 'blocos novos'], [eff.mobs.length, 'criaturas novas']];
  ctx.view.querySelector('[data-stats]').innerHTML = stats.map(([n, l]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join('');

  const integrity = checkIntegrity(plan);
  const alerts = ctx.view.querySelector('[data-alerts]');
  alerts.innerHTML = integrity.length ? `
    <div class="alert alert--danger">${icon('alert')}
      <div><p><b>${integrity.length === 1 ? 'Há 1 problema' : `Há ${integrity.length} problemas`} no plano:</b></p>
        <ul>${integrity.slice(0, 6).map((i) => `<li>${esc(i.text)}</li>`).join('')}</ul>
        <div class="row" style="margin-top:8px"><button class="btn btn--sm" data-revalidate>${icon('refresh')} Revalidar e corrigir</button></div>
      </div>
    </div>` : '';
  alerts.querySelector('[data-revalidate]')?.addEventListener('click', (e) => revalidate(ctx, e.currentTarget));

  const warnCount = (plan.warnings || []).length + (plan.notes || []).length;
  const tabs = [
    ['mods', java ? 'Mods' : 'Addons prontos', approved.length],
    ['custom', 'Criado do zero', created],
    ['recipes', 'Receitas', eff.recipes.length],
    ['warnings', 'Avisos', warnCount],
  ];
  ctx.view.querySelector('[data-tabs]').innerHTML = tabs.map(([id, label, n]) => `
    <button class="tab ${ctx.tab === id ? 'is-active' : ''}" role="tab" aria-selected="${ctx.tab === id}" data-tab="${id}">${esc(label)} <span class="count">${n}</span></button>`).join('');

  const body = ctx.view.querySelector('[data-tab-body]');
  if (ctx.tab === 'mods') renderModsTab(ctx, body);
  else if (ctx.tab === 'custom') renderCustomTab(ctx, body);
  else if (ctx.tab === 'recipes') renderRecipesTab(ctx, body);
  else renderWarningsTab(ctx, body, integrity);

  const why = ctx.view.querySelector('[data-approve-why]');
  const nothing = !approved.length && !created;
  why.textContent = nothing
    ? 'O plano está vazio: adicione mods ou conteúdo antes de gerar.'
    : integrity.length ? 'Há problemas no plano (veja acima).' : 'Tudo certo? Aprove para gerar os arquivos.';
  ctx.view.querySelector('[data-approve]').disabled = nothing;
}

async function revalidate(ctx, btn) {
  btn?.classList.add('is-loading');
  try {
    const warnings = await revalidatePlan(ctx.pack.plan, packInput(ctx.pack));
    mergeWarnings(ctx.pack.plan, warnings);
    await persist(ctx);
    toast(warnings.length ? `Revalidado: ${warnings.length} aviso(s) novo(s).` : 'Plano revalidado: dependências e conflitos conferidos.');
  } catch (err) {
    toast(`Não foi possível revalidar: ${err.message}`, 'error');
  }
  if (ctx.alive) refreshPlan(ctx);
}

function mergeWarnings(plan, warnings) {
  const have = new Set((plan.warnings || []).map((w) => w.text));
  warnings.forEach((w) => { if (!have.has(w.text)) plan.warnings.push(w); });
}

/* ---------- Aba: mods / addons ---------- */

function modRow(m, java) {
  const removed = m.status !== 'approved';
  const tags = [];
  if (m.auto === 'dependency') tags.push('<span class="tag tag--info">Dependência</span>');
  else if (m.auto === 'essential' || m.auto === 'essential-perf' || m.auto === 'loader') tags.push('<span class="tag">Essencial</span>');
  if (m.projectType && m.projectType !== 'mod' && m.projectType !== 'addon') tags.push(`<span class="tag">${esc({ resourcepack: 'Resource pack', shader: 'Shader', datapack: 'Datapack' }[m.projectType] || m.projectType)}</span>`);
  tags.push(m.license?.redistributable
    ? `<span class="tag tag--ok" title="${esc(m.license.label)}">Pode ir no arquivo</span>`
    : `<span class="tag tag--warn" title="${esc(m.license?.label || '')}">Só link</span>`);
  if (java && m.serverSide === 'unsupported') tags.push('<span class="tag">Só cliente</span>');
  return `
    <div class="item ${removed ? 'is-removed' : ''}" data-key="${esc(m.key)}">
      <div class="item__icon">${m.icon ? `<img src="${esc(safeUrl(m.icon))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : icon(m.source === 'link' ? 'link' : 'box')}</div>
      <div class="item__body">
        <div class="item__title"><a href="${esc(safeUrl(m.url))}" target="_blank" rel="noopener">${esc(m.title)}</a>${tags.join('')}</div>
        <div class="item__meta">
          ${m.downloads != null ? `<span>${icon('download')} ${fmtCompact(m.downloads)} downloads</span>` : ''}
          ${m.version?.versionNumber ? `<span>${icon('package')} ${esc(m.version.versionNumber)}</span>` : ''}
          <span>${icon('external')} ${esc(sourceLabel(m))}</span>
          <span>${icon('shield')} ${esc(m.license?.label || 'Licença desconhecida')}</span>
        </div>
        <div class="item__reason">${esc(m.reason || m.description || '')}${m.dependencyOf?.length ? ` <span class="muted">Necessário para: ${esc(m.dependencyOf.join(', '))}.</span>` : ''}${removed && m.removedReason ? ` <em class="muted">(${esc(m.removedReason)})</em>` : ''}</div>
      </div>
      <div class="item__actions">
        ${removed
    ? `<button class="btn btn--sm" data-restore>${icon('undo')} Restaurar</button>`
    : `${m.source === 'link' ? '' : `<button class="btn btn--sm btn--ghost" data-swap>${icon('swap')} Trocar</button>`}<button class="btn btn--sm btn--ghost" data-remove>${icon('trash')} Remover</button>`}
      </div>
    </div>`;
}

function renderModsTab(ctx, body) {
  const { pack } = ctx;
  const plan = pack.plan;
  const java = pack.edition === 'java';
  const input = packInput(pack);
  const rank = { core: 0, recommended: 1, optional: 2 };
  const list = [...plan.mods].sort((a, b) => {
    const ra = a.status !== 'approved' ? 3 : a.auto === 'dependency' ? 2 : 0;
    const rb = b.status !== 'approved' ? 3 : b.auto === 'dependency' ? 2 : 0;
    return ra - rb || (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1) || (b.downloads ?? -1) - (a.downloads ?? -1);
  });
  const canSearch = java || hasCurseForge();
  body.innerHTML = `
    <div class="row row--between" style="margin-bottom:var(--gap-3)">
      <p class="hint" style="margin:0">${java
    ? `Todos os mods têm versão para <b>${esc(input.version)} + ${esc(LOADER_NAMES[input.loader])}</b>. As dependências são adicionadas sozinhas.`
    : 'Addons prontos vêm do CurseForge (busca automática) ou de qualquer site, colando o link. Todo o resto é criado do zero pelo ForjaPack.'}</p>
      <div class="row">
        ${canSearch ? `<button class="btn btn--sm btn--primary" data-add>${icon('plus')} Adicionar ${java ? 'mod' : 'addon'}</button>` : ''}
        <button class="btn btn--sm ${canSearch ? 'btn--ghost' : 'btn--primary'}" data-add-link>${icon('link')} Colar link</button>
        ${java ? `<button class="btn btn--sm btn--ghost" data-reval>${icon('refresh')} Revalidar</button>` : ''}
      </div>
    </div>
    ${java ? '' : otherSitesBox(plan)}
    ${list.length ? `<div class="item-list">${list.map((m) => modRow(m, java)).join('')}</div>` : `
      <div class="empty">${icon('box')}<h3>${java ? 'Nenhum mod no plano' : 'Nenhum addon pronto ainda'}</h3>
        <p>${java ? 'Use "Adicionar mod" para buscar no Modrinth.' : hasCurseForge()
    ? 'Use "Adicionar addon" para buscar no CurseForge, ou ache addons no MCPEDL (acima) e toque em "Colar link".'
    : 'Ache addons no MCPEDL (botões acima) ou em qualquer site e toque em "Colar link". Com a <a href="#/config">chave do CurseForge</a>, o ForjaPack também busca addons sozinho. Mesmo sem addons prontos, o pack funciona com o conteúdo criado do zero.'}</p></div>`}`;

  body.querySelector('[data-add-link]').addEventListener('click', () => openLinkDialog(ctx));
  body.querySelector('[data-mcpedl-form]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = e.currentTarget.querySelector('input').value.trim();
    if (q) window.open(mcpedlSearchUrl(q), '_blank', 'noopener');
  });

  body.querySelector('[data-add]')?.addEventListener('click', () => {
    openModSearch({
      input,
      title: java ? 'Adicionar mod' : 'Adicionar addon',
      excludeIds: plan.mods.filter((m) => m.status === 'approved').map((m) => m.id),
      onPick: async (project) => {
        const { entry, warnings } = await addProjectToPlan(plan, project, input, { reason: 'Adicionado por você.' });
        mergeWarnings(plan, warnings);
        await persist(ctx);
        toast(`${entry.title} adicionado ao pack.`);
        if (ctx.alive) refreshPlan(ctx);
      },
    });
  });
  body.querySelector('[data-reval]')?.addEventListener('click', (e) => revalidate(ctx, e.currentTarget));

  body.querySelectorAll('[data-key]').forEach((row) => {
    const entry = plan.mods.find((m) => m.key === row.dataset.key);
    row.querySelector('[data-remove]')?.addEventListener('click', async () => {
      const dependents = plan.mods.filter((m) => m.status === 'approved' && m !== entry
        && (m.version?.dependencies || []).some((d) => d.type === 'required' && d.projectId === entry.id));
      if (dependents.length) {
        const ok = await confirmDialog('Remover dependência?', `${entry.title} é necessário para ${dependents.map((d) => d.title).join(', ')}. Sem ele, esses mods não abrem. Remover mesmo assim?`, 'Remover', true);
        if (!ok) return;
      }
      entry.status = 'removed';
      entry.removedReason = 'Removido por você.';
      if (java) pruneOrphanDependencies(plan.mods);
      await persist(ctx);
      refreshPlan(ctx);
    });
    row.querySelector('[data-restore]')?.addEventListener('click', async (e) => {
      entry.status = 'approved';
      entry.removedReason = '';
      if (java) {
        e.currentTarget.classList.add('is-loading');
        try {
          mergeWarnings(plan, await revalidatePlan(plan, input));
        } catch (err) {
          toast(`Restaurado, mas não consegui revalidar: ${err.message}`, 'warn');
        }
      }
      await persist(ctx);
      if (ctx.alive) refreshPlan(ctx);
    });
    row.querySelector('[data-swap]')?.addEventListener('click', () => {
      const firstCat = (entry.categories || []).find((c) => !['forge', 'fabric', 'neoforge', 'quilt', 'library'].includes(c));
      openModSearch({
        input,
        title: `Trocar ${entry.title} por…`,
        initialQuery: firstCat || '',
        actionLabel: 'Usar este',
        excludeIds: plan.mods.filter((m) => m.status === 'approved').map((m) => m.id),
        onPick: async (project) => {
          const { entry: added, warnings } = await addProjectToPlan(plan, project, input, {
            reason: `Escolhido por você no lugar de ${entry.title}.`,
            replaceKey: entry.key,
          });
          mergeWarnings(plan, warnings);
          if (java) pruneOrphanDependencies(plan.mods);
          await persist(ctx);
          toast(`${entry.title} trocado por ${added.title}.`);
          if (ctx.alive) refreshPlan(ctx);
        },
      });
    });
  });
}

/** Termos de busca do pack (planos antigos não guardavam: recalcula pelos temas). */
function planSearchTerms(plan) {
  if (plan.searches?.length) return plan.searches;
  const themes = (plan.themes || []).map((id) => THEMES.find((t) => t.id === id)).filter(Boolean);
  return searchTermsFor(themes.length ? themes : [GENERIC_THEME], null, 8);
}

/**
 * Caixa "Procurar no MCPEDL": buscas prontas do pack + busca livre.
 * O MCPEDL não tem API pública, então o ForjaPack só abre a busca no site;
 * o usuário escolhe o addon lá e cola o link aqui.
 */
function otherSitesBox(plan) {
  const terms = planSearchTerms(plan);
  return `
    <div class="sites-box">
      <div class="sites-box__head">${icon('search')}
        <div>
          <b>Procurar mais addons no MCPEDL</b>
          <p class="hint">Abre a busca do MCPEDL numa nova aba. Gostou de um addon? Copie o link da página dele e toque em <b>Colar link</b>. Também vale link de qualquer outro site.</p>
        </div>
      </div>
      ${terms.length ? `<div class="chips">${terms.map((q) => `<a class="chip" href="${esc(mcpedlSearchUrl(q))}" target="_blank" rel="noopener">${icon('external')} ${esc(q)}</a>`).join('')}</div>` : ''}
      <form class="input-group" data-mcpedl-form role="search">
        <input class="input" type="search" placeholder="Outra busca (em inglês, ex.: furniture)" aria-label="Buscar no MCPEDL" maxlength="80">
        <button class="btn" type="submit">${icon('search')} Buscar</button>
      </form>
    </div>`;
}

/**
 * "Colar link": põe no plano um addon/mod de qualquer site (MCPEDL, Planet Minecraft…).
 * Link do Modrinth no Java é conferido pela API (versão + dependências), como um mod buscado.
 */
function openLinkDialog(ctx) {
  const { pack } = ctx;
  const plan = pack.plan;
  const java = pack.edition === 'java';
  const input = packInput(pack);
  const kind = java ? 'mod' : 'addon';
  const form = document.createElement('form');
  form.className = 'stack';
  form.noValidate = true;
  form.innerHTML = `
    <p class="hint" style="margin:0">${java
    ? 'Cole o link da página do mod. Link do Modrinth é conferido (versão e dependências); de outros sites, o mod entra como link para você baixar.'
    : 'Cole o link da página do addon no MCPEDL, CurseForge, Planet Minecraft ou qualquer site. Ele entra no pack como link, e o LEIA-ME mostra onde baixar.'}</p>
    <div class="field"><label for="fl-url">Link da página</label>
      <input id="fl-url" class="input" name="url" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://mcpedl.com/nome-do-addon/"></div>
    <div class="field"><label for="fl-title">Nome</label>
      <input id="fl-title" class="input" name="title" maxlength="80" placeholder="Sai do link, se você deixar em branco"></div>
    <div class="field"><label for="fl-note">Para que serve? (opcional)</label>
      <input id="fl-note" class="input" name="note" maxlength="200" placeholder="Ex.: móveis para decorar a casa"></div>
    <p class="form-error" data-err role="alert" hidden></p>`;
  const urlEl = form.querySelector('[name="url"]');
  const titleEl = form.querySelector('[name="title"]');
  const errEl = form.querySelector('[data-err]');
  let titleTouched = false;
  titleEl.addEventListener('input', () => { titleTouched = Boolean(titleEl.value.trim()); });
  urlEl.addEventListener('input', () => {
    urlEl.classList.remove('is-invalid');
    errEl.hidden = true;
    const r = checkLink(urlEl.value);
    if (r.ok && !titleTouched) titleEl.placeholder = titleFromUrl(r.url);
  });
  const fail = (msg) => {
    errEl.textContent = msg;
    errEl.hidden = false;
    urlEl.classList.add('is-invalid');
    urlEl.focus();
  };

  const save = async (close, btn) => {
    const r = checkLink(urlEl.value);
    if (!r.ok) return fail(r.error);
    const same = plan.mods.find((m) => m.status === 'approved' && (m.url === r.url || m.key === `link:${r.url}`));
    if (same) return fail(`Este ${kind} já está no pack (${same.title}).`);
    const title = titleEl.value.trim() || titleFromUrl(r.url);
    const note = form.querySelector('[name="note"]').value;
    btn.classList.add('is-loading');
    btn.disabled = true;
    try {
      const slug = java ? modrinthSlugFromUrl(r.url) : null;
      let added = null;
      if (slug) {
        const [project] = await getProjects([slug]).catch(() => []);
        if (project) {
          const { entry, warnings } = await addProjectToPlan(plan, project, input, { reason: note.trim() || 'Adicionado por você (link do Modrinth).' });
          mergeWarnings(plan, warnings);
          added = entry;
        }
      }
      if (!added) {
        added = makeLinkEntry({ url: r.url, title, note, edition: pack.edition });
        const old = plan.mods.findIndex((m) => m.key === added.key);
        if (old >= 0) plan.mods.splice(old, 1, added);
        else plan.mods.push(added);
      }
      await persist(ctx);
      close();
      toast(`${added.title} adicionado ao pack${added.source === 'link' ? ` (link do ${siteName(added.url)})` : ''}.`);
      if (ctx.alive) refreshPlan(ctx);
    } catch (err) {
      btn.classList.remove('is-loading');
      btn.disabled = false;
      fail(err.message);
    }
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    form.closest('.modal')?.querySelector('.modal__foot .btn--primary')?.click();
  });
  openModal({
    title: `Colar link de ${kind}`,
    body: form,
    actions: [
      { label: 'Cancelar', kind: 'ghost' },
      { label: 'Adicionar ao pack', kind: 'primary', onClick: (close, btn) => save(close, btn) },
    ],
  });
}

/* ---------- Aba: conteúdo criado do zero ---------- */

function itemDetail(it) {
  if (it.kind === 'food') return `Recupera ${it.nutrition} de fome`;
  if (it.kind === 'weapon') return `Dano ${it.damage} · durabilidade ${it.durability}`;
  if (it.kind === 'tool') return `Dano ${it.damage} · durabilidade ${it.durability}`;
  if (it.kind === 'armor') return `Peitoral · durabilidade ${it.durability}`;
  if (it.kind === 'magic') return `Habilidade: ${ABILITIES[it.ability] || it.ability}`;
  return it.description || 'Material de criação';
}

function customCard(type, x, pack) {
  const thumb = type === 'item' ? itemThumb(x, pack) : type === 'block' ? blockThumb(x, pack) : mobThumb(x, pack);
  const sub = type === 'item'
    ? `${ITEM_KIND_PT[x.kind]} · ${ITEM_STYLE_PT[x.style] || x.style}`
    : type === 'block' ? `Bloco · ${BLOCK_STYLE_PT[x.style] || x.style}${x.light ? ` · luz ${x.light}` : ''}`
      : `${MOB_MODEL_PT[x.model]} · ${BEHAVIOR_PT[x.behavior]}${x.flying ? ' · voa' : ''}`;
  const detail = type === 'item' ? itemDetail(x)
    : type === 'block' ? `Dureza ${x.hardness}`
      : `Vida ${x.health}${x.damage ? ` · dano ${x.damage}` : ''} · ${SPAWN_PT[x.spawn]}`;
  return `
    <div class="custom-card ${x.removed ? 'is-removed' : ''}" data-type="${type}" data-id="${esc(x.id)}">
      <img src="${thumb}" alt="Textura de ${esc(x.name)}" width="48" height="48">
      <div class="grow" style="min-width:0">
        <strong>${esc(x.name)}</strong>
        <small>${esc(sub)}</small>
        <small>${esc(detail)}</small>
      </div>
      <div class="stack" style="gap:4px">
        <button class="btn btn--icon btn--sm btn--ghost" data-edit title="Editar" aria-label="Editar ${esc(x.name)}">${icon('edit')}</button>
        <button class="btn btn--icon btn--sm btn--ghost" data-toggle title="${x.removed ? 'Restaurar' : 'Remover'}" aria-label="${x.removed ? 'Restaurar' : 'Remover'} ${esc(x.name)}">${icon(x.removed ? 'undo' : 'trash')}</button>
      </div>
    </div>`;
}

function renderCustomTab(ctx, body) {
  const { pack } = ctx;
  const plan = pack.plan;
  const c = plan.custom;
  const java = pack.edition === 'java';
  const oldBedrock = !java && compareVersions(pack.version, BEDROCK_MIN_CUSTOM_CONTENT) < 0;
  const section = (type, title, list, limit, note) => `
    <section class="stack" style="gap:10px">
      <div class="row row--between">
        <h3 style="margin:0">${title} <span class="muted">(${list.filter((x) => !x.removed).length})</span></h3>
        <button class="btn btn--sm" data-new="${type}" ${list.length >= limit ? 'disabled title="Limite atingido"' : ''}>${icon('plus')} ${type === 'item' ? 'Novo item' : type === 'block' ? 'Novo bloco' : 'Nova criatura'}</button>
      </div>
      ${note ? `<p class="hint" style="margin:0">${note}</p>` : ''}
      ${list.length ? `<div class="custom-grid">${list.map((x) => customCard(type, x, pack)).join('')}</div>` : '<p class="muted" style="margin:0">Nada aqui ainda.</p>'}
    </section>`;
  const kitItems = c.items.filter((i) => !i.removed);
  body.innerHTML = `
    <div class="stack stack--lg">
      ${oldBedrock ? `<div class="alert alert--warn">${icon('alert')}<div><p>Esta versão do Bedrock é anterior à ${BEDROCK_MIN_CUSTOM_CONTENT}: o conteúdo abaixo não será gerado. Mude a versão para uma mais nova para usá-lo.</p></div></div>` : ''}
      <p class="hint" style="margin:0">Tudo aqui é criado pelo ForjaPack com texturas próprias${java ? '' : ', modelos 3D'} e entra no pack. Clique em ${icon('edit')} para mudar nome, estilo, cores e atributos; as texturas podem ser pintadas na <a href="#/preview?id=${encodeURIComponent(pack.id)}">Pré-visualização 3D</a>.</p>
      ${section('item', 'Itens', c.items, LIMITS.items, java ? 'No Java, os itens são feitos a partir de itens do jogo com nome, textura e atributos próprios (datapack + resource pack).' : '')}
      ${section('block', 'Blocos', c.blocks, LIMITS.blocks, java ? 'No Java, blocos novos precisam de um mod: eles vão num esqueleto de mod (código-fonte para compilar).' : '')}
      ${section('mob', 'Criaturas', c.mobs, LIMITS.mobs, java ? 'No Java, as criaturas são variantes de mobs do jogo com nome, vida, força, tamanho e drops próprios (o visual é o do mob original).' : 'Cada criatura ganha modelo 3D, animações, textura, ovo e regras para aparecer no mundo.')}
      <section class="stack" style="gap:10px">
        <h3 style="margin:0">Boas-vindas e kit inicial</h3>
        <div class="field">
          <label for="fp-welcome">Mensagem ao entrar no mundo</label>
          <input id="fp-welcome" class="input" maxlength="200" value="${esc(c.welcome_message || '')}">
        </div>
        ${kitItems.length ? `<div class="field"><span class="label">Kit inicial (até 6 itens, dado uma vez a cada jogador)</span>
          <div class="chips" data-kit>${kitItems.map((i) => `<button type="button" class="chip ${c.starter_kit.includes(i.id) ? 'is-selected' : ''}" data-kit-id="${esc(i.id)}">${esc(i.name)}</button>`).join('')}</div></div>` : ''}
      </section>
    </div>`;

  body.querySelectorAll('[data-new]').forEach((b) => b.addEventListener('click', () => editCustom(ctx, b.dataset.new, null)));
  body.querySelectorAll('.custom-card').forEach((card) => {
    const type = card.dataset.type;
    const list = type === 'item' ? c.items : type === 'block' ? c.blocks : c.mobs;
    const x = list.find((v) => v.id === card.dataset.id);
    card.querySelector('[data-edit]').addEventListener('click', () => editCustom(ctx, type, x));
    card.querySelector('[data-toggle]').addEventListener('click', async () => {
      x.removed = !x.removed;
      if (x.removed && type === 'item') c.starter_kit = c.starter_kit.filter((id) => id !== x.id);
      await persist(ctx);
      refreshPlan(ctx);
    });
  });
  const welcome = body.querySelector('#fp-welcome');
  welcome.addEventListener('input', debounce(() => { c.welcome_message = welcome.value.trim(); persist(ctx); }, 500));
  body.querySelector('[data-kit]')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-kit-id]');
    if (!b) return;
    const id = b.dataset.kitId;
    if (c.starter_kit.includes(id)) c.starter_kit = c.starter_kit.filter((k) => k !== id);
    else if (c.starter_kit.length < 6) c.starter_kit.push(id);
    else { toast('O kit inicial aceita até 6 itens.', 'warn'); return; }
    b.classList.toggle('is-selected', c.starter_kit.includes(id));
    await persist(ctx);
  });
}

const DEFAULTS = {
  item: () => ({ name: 'Novo item', kind: 'material', style: 'gem', color: '#10b981', secondary_color: '#3d4750', description: '', nutrition: 6, damage: 6, durability: 800, ability: 'cura', glint: false }),
  block: () => ({ name: 'Novo bloco', style: 'bricks', color: '#7c8a96', secondary_color: '#5b6873', hardness: 2, light: 0, drops_item: '' }),
  mob: () => ({ name: 'Nova criatura', model: 'quadruped', behavior: 'passive', health: 20, damage: 4, speed: 0.25, size: 'medium', flying: false, spawn: 'overworld', color: '#8e6b4f', secondary_color: '#2c3e50', drops: [] }),
};

/** Formulário (modal) para criar/editar um item, bloco ou criatura. */
function editCustom(ctx, type, original) {
  const { pack } = ctx;
  const c = pack.plan.custom;
  const x = { ...DEFAULTS[type](), ...(original || {}) };
  // Campos zerados pelo tipo atual ganham um valor inicial razoável se o tipo mudar.
  if (type === 'item') ['nutrition', 'damage', 'durability'].forEach((k) => { if (!x[k]) x[k] = DEFAULTS.item()[k]; });
  if (type === 'item' && (!x.ability || x.ability === 'none')) x.ability = 'cura';
  if (type === 'mob' && !x.damage) x.damage = 4;
  const items = c.items.filter((i) => !i.removed && i.id !== x.id);
  const num = (name, label, value, min, max, step = 1) => `
    <div class="field"><label for="ce-${name}">${label}</label><input id="ce-${name}" class="input" type="number" name="${name}" value="${esc(value)}" min="${min}" max="${max}" step="${step}"></div>`;
  const sel = (name, label, map, value) => `
    <div class="field"><label for="ce-${name}">${label}</label><select id="ce-${name}" class="select" name="${name}">${optionsHtml(map, value, esc)}</select></div>`;
  const colors = `
    <div class="row">
      <label class="check"><input type="color" name="color" value="${esc(x.color)}"> Cor principal</label>
      <label class="check"><input type="color" name="secondary_color" value="${esc(x.secondary_color)}"> Cor secundária</label>
    </div>`;
  let fields = '';
  if (type === 'item') {
    fields = `
      ${sel('kind', 'Tipo', ITEM_KIND_PT, x.kind)}
      ${sel('style', 'Desenho da textura', Object.fromEntries(ITEM_STYLES.map((s) => [s, ITEM_STYLE_PT[s] || s])), x.style)}
      ${colors}
      <div class="field"><label for="ce-description">Descrição (aparece no item)</label><input id="ce-description" class="input" name="description" maxlength="160" value="${esc(x.description)}"></div>
      <div data-kind="food">${num('nutrition', 'Fome recuperada (1–20)', x.nutrition, 1, 20)}</div>
      <div data-kind="weapon tool">${num('damage', 'Dano (1–30)', x.damage, 1, 30)}</div>
      <div data-kind="weapon tool armor">${num('durability', 'Durabilidade (10–5000)', x.durability, 10, 5000)}</div>
      <div data-kind="magic">${sel('ability', 'Habilidade ao usar', Object.fromEntries(Object.entries(ABILITIES).filter(([k]) => k !== 'none')), x.ability === 'none' ? 'cura' : x.ability)}</div>
      <label class="check"><input type="checkbox" name="glint" ${x.glint ? 'checked' : ''}> Brilho de encantamento</label>`;
  } else if (type === 'block') {
    fields = `
      ${sel('style', 'Desenho da textura', Object.fromEntries(BLOCK_STYLES.map((s) => [s, BLOCK_STYLE_PT[s] || s])), x.style)}
      ${colors}
      ${num('hardness', 'Dureza (0.2–50)', x.hardness, 0.2, 50, 0.1)}
      ${num('light', 'Luz emitida (0–15)', x.light, 0, 15)}
      ${sel('drops_item', 'Ao quebrar, solta', { '': 'O próprio bloco', ...Object.fromEntries(items.map((i) => [i.id, i.name])) }, x.drops_item)}`;
  } else {
    const drop = x.drops[0] || { item: '', min: 1, max: 2 };
    const vanillaDrop = x.drops.find((d) => d.item.startsWith('minecraft:'));
    fields = `
      ${sel('model', 'Corpo', MOB_MODEL_PT, x.model)}
      ${sel('behavior', 'Comportamento', BEHAVIOR_PT, x.behavior)}
      ${sel('size', 'Tamanho', SIZE_PT, x.size)}
      ${sel('spawn', 'Onde aparece', SPAWN_PT, x.spawn)}
      ${colors}
      ${num('health', 'Vida (1–500)', x.health, 1, 500)}
      <div data-behavior="hostile neutral">${num('damage', 'Dano do ataque (1–50)', x.damage, 1, 50)}</div>
      ${num('speed', 'Velocidade (0.1–0.6)', x.speed, 0.1, 0.6, 0.01)}
      <label class="check"><input type="checkbox" name="flying" ${x.flying ? 'checked' : ''}> Voa</label>
      ${sel('drop_item', 'Drop principal', { '': vanillaDrop ? `Manter: ${refName(vanillaDrop.item)}` : 'Nenhum', ...Object.fromEntries(items.map((i) => [i.id, i.name])) }, items.some((i) => i.id === drop.item) ? drop.item : '')}
      <div class="row">${num('drop_min', 'Mínimo', drop.min, 0, 16)}${num('drop_max', 'Máximo', drop.max, 1, 16)}</div>`;
  }
  const bodyEl = document.createElement('form');
  bodyEl.className = 'stack';
  bodyEl.noValidate = true;
  bodyEl.innerHTML = `
    <div class="row" style="align-items:center">
      <img data-preview width="64" height="64" alt="Prévia" style="width:64px;height:64px;image-rendering:pixelated;border-radius:10px;border:1px solid var(--border);background:var(--bg-2)">
      <div class="field grow"><label for="ce-name">Nome</label><input id="ce-name" class="input" name="name" maxlength="48" value="${esc(x.name)}" required></div>
    </div>
    ${fields}`;

  const read = () => {
    const fd = new FormData(bodyEl);
    const out = { ...x };
    fd.forEach((v, k) => { out[k] = v; });
    ['nutrition', 'damage', 'durability', 'hardness', 'light', 'health', 'speed'].forEach((k) => { if (k in out) out[k] = Number(out[k]); });
    if (type === 'item') out.glint = bodyEl.querySelector('[name=glint]').checked;
    if (type === 'mob') {
      out.flying = bodyEl.querySelector('[name=flying]').checked;
      const keepVanilla = x.drops.filter((d) => d.item.startsWith('minecraft:'));
      const min = Number(out.drop_min) || 0;
      const max = Math.max(min, Number(out.drop_max) || 1);
      out.drops = out.drop_item ? [{ item: out.drop_item, min, max }] : keepVanilla.slice(0, 1).map((d) => ({ ...d, min, max }));
      delete out.drop_item; delete out.drop_min; delete out.drop_max;
    }
    out.name = String(out.name || '').trim() || DEFAULTS[type]().name;
    return out;
  };
  const preview = bodyEl.querySelector('[data-preview]');
  const sync = () => {
    const v = read();
    preview.src = type === 'item' ? itemThumb(v, null) : type === 'block' ? blockThumb(v, null) : mobThumb(v, null);
    bodyEl.querySelectorAll('[data-kind]').forEach((d) => d.classList.toggle('hidden', !d.dataset.kind.split(' ').includes(v.kind)));
    bodyEl.querySelectorAll('[data-behavior]').forEach((d) => d.classList.toggle('hidden', !d.dataset.behavior.split(' ').includes(v.behavior)));
  };
  bodyEl.addEventListener('input', sync);
  bodyEl.addEventListener('change', sync);
  sync();

  const save = async (close) => {
    const v = read();
    const list = type === 'item' ? c.items : type === 'block' ? c.blocks : c.mobs;
    if (original) {
      Object.assign(original, v);
    } else {
      const used = new Set([...c.items, ...c.blocks, ...c.mobs].map((e) => e.id));
      let id = slugId(v.name, type);
      const base = id;
      let n = 2;
      while (used.has(id)) id = `${base}_${n++}`;
      list.push({ ...v, id, removed: false });
    }
    // Normaliza (limites, cores e receitas) com as mesmas regras do planejador.
    const { custom } = sanitizeCustom(c, { edition: pack.edition, version: pack.version, lightweight: false });
    pack.plan.custom = custom;
    await persist(ctx);
    close();
    toast(original ? `${v.name} atualizado.` : `${v.name} criado.`);
    if (ctx.alive) refreshPlan(ctx);
  };
  bodyEl.addEventListener('submit', (e) => { e.preventDefault(); });
  openModal({
    title: original ? `Editar ${original.name}` : DEFAULTS[type]().name,
    body: bodyEl,
    actions: [
      { label: 'Cancelar', kind: 'ghost' },
      { label: original ? 'Salvar' : 'Criar', kind: 'primary', onClick: (close) => save(close) },
    ],
  });
}

/* ---------- Aba: receitas ---------- */

function renderRecipesTab(ctx, body) {
  const { pack } = ctx;
  const c = pack.plan.custom;
  const java = pack.edition === 'java';
  const eff = new Set(effectiveCustom(c).recipes);
  const typeLabel = { shaped: 'Mesa de trabalho (com formato)', shapeless: 'Mesa de trabalho (sem formato)', smelting: 'Fornalha' };
  body.innerHTML = `
    <p class="hint">Receitas para fabricar o conteúdo novo.${pack.edition === 'bedrock' ? ' O livro-guia do pack (livro + graveto) é adicionado automaticamente.' : ' No Java, receitas que usam itens personalizados como ingrediente só funcionam no Bedrock e ficam de fora.'}</p>
    ${c.recipes.length ? `<div class="item-list">${c.recipes.map((r, i) => {
    const disabledByItem = !r.removed && !c.recipes[i].removed && !eff.has(r);
    const javaSkip = java && r.bedrockOnly;
    return `
      <div class="item ${r.removed ? 'is-removed' : ''}" data-recipe="${i}">
        <div class="item__icon">${icon(r.type === 'smelting' ? 'zap' : 'grid')}</div>
        <div class="item__body">
          <div class="item__title">${esc(recipeText(r, c))}
            ${disabledByItem ? '<span class="tag tag--warn">Desativada: usa um item removido</span>' : ''}
            ${javaSkip ? '<span class="tag tag--warn">Só Bedrock</span>' : ''}</div>
          <div class="item__meta"><span>${esc(typeLabel[r.type])}</span>${r.type === 'shaped' ? `<span class="mono">${esc(r.pattern.map((p) => `[${p.replace(/ /g, '·')}]`).join(' '))}</span>` : ''}</div>
        </div>
        <div class="item__actions"><button class="btn btn--sm btn--ghost" data-toggle>${icon(r.removed ? 'undo' : 'trash')} ${r.removed ? 'Restaurar' : 'Remover'}</button></div>
      </div>`;
  }).join('')}</div>` : `<div class="empty">${icon('grid')}<h3>Nenhuma receita</h3><p>Os itens novos chegam pelo kit inicial, por drops das criaturas ou por comando.</p></div>`}`;
  body.querySelectorAll('[data-recipe]').forEach((row) => {
    row.querySelector('[data-toggle]').addEventListener('click', async () => {
      const r = c.recipes[Number(row.dataset.recipe)];
      r.removed = !r.removed;
      await persist(ctx);
      refreshPlan(ctx);
    });
  });
}

/* ---------- Aba: avisos ---------- */

function renderWarningsTab(ctx, body, integrity) {
  const plan = ctx.pack.plan;
  const cls = { danger: 'alert--danger', warn: 'alert--warn', info: '' };
  const blocks = [
    ...integrity.map((w) => ({ level: 'danger', text: w.text })),
    ...(plan.warnings || []),
    ...(plan.notes || []).map((n) => ({ level: 'info', text: n })),
  ];
  body.innerHTML = blocks.length
    ? `<div class="stack">${blocks.map((w) => `<div class="alert ${cls[w.level] ?? ''}">${icon(w.level === 'info' ? 'info' : 'alert')}<div><p>${esc(w.text)}</p></div></div>`).join('')}</div>`
    : `<div class="empty">${icon('check')}<h3>Nenhum aviso</h3><p>Compatibilidade, dependências, conflitos e licenças conferidos.</p></div>`;
}

/* ---------- Aprovar ---------- */

async function approve(ctx) {
  const plan = ctx.pack.plan;
  const issues = checkIntegrity(plan);
  if (issues.length) {
    const ok = await confirmDialog('Gerar mesmo com problemas?', `${issues[0].text}${issues.length > 1 ? ` (e mais ${issues.length - 1})` : ''} Use "Revalidar e corrigir" para resolver. Gerar assim mesmo?`, 'Gerar mesmo assim', true);
    if (!ok) return;
  }
  ctx.pack.status = 'built';
  ctx.pack.build = (ctx.pack.build || 0) + 1;
  ctx.pack.approvedAt = new Date().toISOString();
  await persist(ctx);
  ctx.bundleTab = null;
  ctx.openFile = null;
  history.replaceState(null, '', `#/criar?id=${encodeURIComponent(ctx.pack.id)}`);
  await showResult(ctx);
}

/* ------------------------------------------------------------------ */
/* 3) Gerar e baixar                                                    */
/* ------------------------------------------------------------------ */

async function showResult(ctx, { keepScroll = false } = {}) {
  setStep(ctx, 2);
  const scroll = window.scrollY;
  if (!keepScroll) {
    ctx.view.innerHTML = `
      <div class="card">
        <div class="card__head"><h2>Gerando o pack…</h2>${packTags(ctx.pack)}</div>
        <div class="progress"><div class="progress__bar" style="width:65%"></div></div>
        <p class="muted" style="margin-top:12px">Criando arquivos, texturas e modelos e validando cada JSON…</p>
      </div>`;
  }
  let build;
  try {
    const before = JSON.stringify(ctx.pack.uuids || null);
    build = await buildPack(ctx.pack);
    if (JSON.stringify(ctx.pack.uuids || null) !== before) await persist(ctx);
  } catch (err) {
    console.error(err);
    if (!ctx.alive) return;
    ctx.view.innerHTML = `
      <div class="card"><div class="alert alert--danger">${icon('alert')}<div><p><b>Erro ao gerar o pack:</b> ${esc(err.message || String(err))}</p>
      <button class="btn btn--sm" data-plan>${icon('edit')} Voltar ao plano</button></div></div></div>`;
    ctx.view.querySelector('[data-plan]').addEventListener('click', () => backToPlan(ctx));
    return;
  }
  if (!ctx.alive) return;
  ctx.build = build;
  renderResult(ctx);
  if (keepScroll) window.scrollTo(0, scroll);
}

function backToPlan(ctx) {
  ctx.pack.status = 'plan';
  persist(ctx);
  showPlan(ctx);
}

function renderResult(ctx) {
  const { pack, build } = ctx;
  const plan = pack.plan;
  const java = pack.edition === 'java';
  const errors = build.issues.filter((i) => i.level !== 'warn');
  const softIssues = build.issues.filter((i) => i.level === 'warn');
  const totalFiles = build.bundles.reduce((n, b) => n + Object.keys(b.files).length, 0);
  const mods = plan.mods.filter((m) => m.status === 'approved');
  const eff = effectiveCustom(plan.custom);
  const edited = build.bundles.reduce((n, b) => n + b.edited.length, 0);

  ctx.view.innerHTML = `
    <div class="card">
      <div class="plan-head">
        <div class="grow">
          <h2 style="margin:0">${esc(pack.name)} está pronto!</h2>
          <div class="row" style="gap:6px;margin-top:6px">${packTags(pack)}<span class="tag">build ${pack.build}</span>${edited ? `<span class="tag tag--warn">${edited} arquivo(s) editado(s) à mão</span>` : ''}</div>
          <p class="plan-summary">${totalFiles} arquivos em ${build.bundles.length} pacote(s) · ${mods.length} ${java ? 'mods' : 'addons prontos'} · ${eff.items.length} itens, ${eff.blocks.length} blocos e ${eff.mobs.length} criaturas criados do zero.</p>
        </div>
        <div class="row">
          <button class="btn btn--ghost btn--sm" data-plan>${icon('edit')} Editar plano</button>
          <a class="btn btn--ghost btn--sm" href="#/preview?id=${encodeURIComponent(pack.id)}">${icon('cube')} Ver em 3D</a>
        </div>
      </div>
      <div data-validation style="margin-top:var(--gap-4)">
        ${errors.length ? `
          <div class="alert alert--danger">${icon('alert')}<div>
            <p><b>${errors.length} erro(s) de validação.</b> Corrija no editor de arquivos abaixo antes de exportar:</p>
            <ul class="validation-list">${errors.map((i, n) => `<li><button class="btn btn--sm btn--ghost" data-goto="${n}">${icon('file')} ${esc(i.label)}: ${esc(i.path)}${i.line > 1 || i.col > 1 ? ` (linha ${i.line}, coluna ${i.col})` : ''}</button> ${esc(i.message)}</li>`).join('')}</ul>
          </div></div>` : `
          <div class="alert alert--ok">${icon('check')}<div><p><b>Validação aprovada:</b> ${totalFiles} arquivos conferidos (JSON, ${java ? 'pack.mcmeta, funções' : 'manifest e UUIDs, idioma, scripts'} e imagens) sem nenhum erro.</p></div></div>`}
        ${softIssues.length ? `<div class="alert alert--warn" style="margin-top:8px">${icon('info')}<div><p>${softIssues.map((i) => `${esc(i.path)}: ${esc(i.message)}`).join('<br>')}</p></div></div>` : ''}
      </div>
      <h3 style="margin:var(--gap-5) 0 var(--gap-3)">Baixar</h3>
      <div class="export-grid" data-exports>
        ${exportOptions(pack, build).map((o) => `
          <button class="export-btn ${o.primary ? 'is-main' : ''}" data-export="${o.id}">
            <span class="ic">${icon(o.icon)}</span>
            <span><strong>${esc(o.label)}</strong><small>${esc(o.desc)}</small></span>
          </button>`).join('')}
      </div>
      <p class="hint" style="margin-top:var(--gap-3)">${java
    ? 'Recomendado: <b>.mrpack</b> — abra no Modrinth App ou no Prism Launcher e ele baixa tudo sozinho. Veja o passo a passo na <a href="#/ajuda">Ajuda</a>.'
    : 'Recomendado: <b>.mcaddon</b> — abra o arquivo e o Minecraft importa os dois pacotes. Depois ative-os no mundo. Veja a <a href="#/ajuda">Ajuda</a> para celular e iPhone.'}</p>
    </div>

    <div class="card">
      <div class="accordion">
        ${build.warnings.length ? `<details><summary>${icon('alert')} Avisos da geração (${build.warnings.length})</summary><div class="acc-body"><ul>${build.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div></details>` : ''}
        ${java && build.commands.length ? `<details ${build.warnings.length ? '' : 'open'}><summary>${icon('scroll')} Comandos úteis no jogo</summary><div class="acc-body">
          <p class="hint">Os itens novos chegam pelo kit inicial, receitas, drops ou por estes comandos (precisa de cheats/OP). Qualquer jogador pode abrir o guia com <code>/trigger fp_guia</code>.</p>
          <ul>${build.commands.map((c) => `<li><code>${esc(c)}</code></li>`).join('')}</ul></div></details>` : ''}
        <details><summary>${icon('list')} ${java ? 'Mods do pack' : 'Conteúdo do pack'}</summary><div class="acc-body">
          ${mods.length ? `<ul>${mods.map((m) => `<li><a href="${esc(safeUrl(m.url))}" target="_blank" rel="noopener">${esc(m.title)}</a> <span class="muted">${esc(m.version?.versionNumber || '')} · ${m.license?.redistributable ? 'vai no arquivo' : 'só link'}</span></li>`).join('')}</ul>` : '<p class="muted">Nenhum mod/addon pronto.</p>'}
          ${eff.items.length + eff.blocks.length + eff.mobs.length ? `<p>Criado do zero: ${[...eff.items, ...eff.blocks, ...eff.mobs].map((x) => esc(x.name)).join(', ')}.</p>` : ''}
        </div></details>
      </div>
    </div>

    <div class="card">
      <div class="card__head">
        <h2>Arquivos gerados</h2>
        <span class="hint">Abra e edite qualquer arquivo — o JSON é validado antes de salvar.</span>
      </div>
      <div class="tabs" role="tablist" data-bundles></div>
      <div class="explorer" style="margin-top:var(--gap-3)">
        <div class="tree" data-tree></div>
        <div class="editor" data-editor></div>
      </div>
    </div>`;

  ctx.view.querySelector('[data-plan]').addEventListener('click', () => backToPlan(ctx));
  ctx.view.querySelectorAll('[data-export]').forEach((b) => b.addEventListener('click', () => doExport(ctx, b.dataset.export)));
  ctx.view.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => {
    const issue = errors[Number(b.dataset.goto)];
    ctx.bundleTab = issue.bundle;
    ctx.openFile = issue.path;
    renderExplorer(ctx, issue);
    ctx.view.querySelector('[data-editor]').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
  if (!ctx.bundleTab || !build.bundles.some((b) => b.id === ctx.bundleTab)) ctx.bundleTab = build.bundles[0]?.id || null;
  renderExplorer(ctx);
}

async function doExport(ctx, id) {
  const { pack, build } = ctx;
  const opt = exportOptions(pack, build).find((o) => o.id === id);
  const errors = build.issues.filter((i) => i.level !== 'warn');
  if (errors.length && id !== 'readme' && id !== 'project') {
    const ok = await confirmDialog('Exportar com erros?', `O pack tem ${errors.length} erro(s) de validação e pode não abrir no jogo. Exportar mesmo assim?`, 'Exportar mesmo assim', true);
    if (!ok) return;
  }
  const body = document.createElement('div');
  body.className = 'stack';
  body.innerHTML = `
    <p data-msg style="margin:0">Preparando ${esc(opt.label)}…</p>
    <div class="progress"><div class="progress__bar" style="width:3%"></div></div>
    <div data-note></div>
    <div class="row row--end"><button class="btn btn--ghost" data-close-modal>Fechar</button></div>`;
  const modal = openModal({ title: `Exportando ${opt.label}`, body });
  body.querySelector('[data-close-modal]').addEventListener('click', () => modal.close());
  const msg = body.querySelector('[data-msg]');
  const bar = body.querySelector('.progress__bar');
  let downloaded = false;
  try {
    const res = await runExport(id, pack, build, {
      onProgress: (p) => {
        if (p.phase === 'download') {
          downloaded = true;
          msg.textContent = `Baixando mods que podem ir no arquivo (${p.done}/${p.total}): ${p.name}`;
          bar.style.width = `${Math.round((p.done / p.total) * 70)}%`;
        } else if (p.phase === 'zip') {
          msg.textContent = 'Compactando…';
          bar.style.width = `${Math.round((downloaded ? 70 : 0) + p.percent * (downloaded ? 0.3 : 1))}%`;
        }
      },
    });
    downloadBlob(res.blob, res.filename);
    bar.style.width = '100%';
    msg.innerHTML = `${icon('check')} <b>${esc(res.filename)}</b> (${fmtBytes(res.blob.size)}) foi baixado.`;
    const note = body.querySelector('[data-note]');
    if (res.missing?.length) {
      const titles = res.missing.map((k) => pack.plan.mods.find((m) => m.key === k)?.title || k);
      note.innerHTML = `<div class="alert alert--warn">${icon('info')}<div><p>${titles.length} ${titles.length === 1 ? 'mod não pôde' : 'mods não puderam'} ir dentro do arquivo (licença ou download) e ${titles.length === 1 ? 'está' : 'estão'} no LEIA-ME com o link oficial: ${esc(titles.slice(0, 8).join(', '))}${titles.length > 8 ? '…' : ''}.</p></div></div>`;
    } else if (id === 'mrpack') {
      note.innerHTML = `<div class="alert alert--ok">${icon('check')}<div><p>Abra o arquivo no Modrinth App ou no Prism Launcher: todos os mods serão baixados dos servidores oficiais.</p></div></div>`;
    }
    toast(`${res.filename} baixado.`);
  } catch (err) {
    console.error(err);
    bar.style.width = '0%';
    msg.innerHTML = `<span style="color:var(--danger)">${icon('alert')} Não foi possível exportar: ${esc(err.message || String(err))}</span>`;
  }
}

/* ---------- Explorador e editor de arquivos ---------- */

function treeHtml(paths, active, errorPaths) {
  const root = { dirs: {}, files: [] };
  paths.forEach((p) => {
    const parts = p.split('/');
    let node = root;
    parts.slice(0, -1).forEach((d) => { node = node.dirs[d] || (node.dirs[d] = { dirs: {}, files: [] }); });
    node.files.push(p);
  });
  const fileIcon = (p) => (/\.png$/i.test(p) ? 'image' : /\.(json|mcmeta|bbmodel)$/i.test(p) ? 'fileJson' : 'file');
  const walk = (node, prefix, depth) => {
    const dirs = Object.keys(node.dirs).sort();
    return `<ul>
      ${dirs.map((d) => {
    const full = prefix ? `${prefix}/${d}` : d;
    const open = depth < 1 || (active && active.startsWith(`${full}/`));
    return `<li><details ${open ? 'open' : ''}><summary>${icon('folder')} ${esc(d)}</summary>${walk(node.dirs[d], full, depth + 1)}</details></li>`;
  }).join('')}
      ${node.files.map((p) => `<li><button type="button" class="${p === active ? 'is-active' : ''} ${errorPaths.has(p) ? 'has-error' : ''}" data-file="${esc(p)}">${icon(fileIcon(p))} ${esc(p.split('/').pop())}</button></li>`).join('')}
    </ul>`;
  };
  return walk(root, '', 0);
}

function renderExplorer(ctx, issue = null) {
  const { build } = ctx;
  const tabsEl = ctx.view.querySelector('[data-bundles]');
  const treeEl = ctx.view.querySelector('[data-tree]');
  const editor = ctx.view.querySelector('[data-editor]');
  if (!build.bundles.length) {
    treeEl.innerHTML = '<p class="muted">Nenhum arquivo.</p>';
    editor.innerHTML = '';
    return;
  }
  const bundle = build.bundles.find((b) => b.id === ctx.bundleTab) || build.bundles[0];
  ctx.bundleTab = bundle.id;
  const paths = fileTree(bundle);
  if (!ctx.openFile || !(ctx.openFile in bundle.files)) {
    ctx.openFile = paths.find((p) => /manifest\.json$|pack\.mcmeta$/.test(p)) || paths[0];
  }
  const errorPaths = new Set(build.issues.filter((i) => i.bundle === bundle.id && i.level !== 'warn').map((i) => i.path));
  tabsEl.innerHTML = build.bundles.map((b) => {
    const errs = build.issues.filter((i) => i.bundle === b.id && i.level !== 'warn').length;
    return `<button class="tab ${b.id === bundle.id ? 'is-active' : ''}" role="tab" aria-selected="${b.id === bundle.id}" data-bundle="${b.id}">${esc(b.label)} <span class="count">${errs ? `${errs} erro${errs > 1 ? 's' : ''}` : Object.keys(b.files).length}</span></button>`;
  }).join('');
  treeEl.innerHTML = `<p class="hint" style="margin:4px 6px 8px">${icon('folder')} <span class="mono">${esc(bundle.folder)}/</span></p>${treeHtml(paths, ctx.openFile, errorPaths)}`;

  tabsEl.querySelectorAll('[data-bundle]').forEach((t) => t.addEventListener('click', () => {
    ctx.bundleTab = t.dataset.bundle;
    ctx.openFile = null;
    renderExplorer(ctx);
  }));
  treeEl.querySelectorAll('[data-file]').forEach((b) => b.addEventListener('click', () => {
    ctx.openFile = b.dataset.file;
    treeEl.querySelectorAll('[data-file]').forEach((x) => x.classList.toggle('is-active', x === b));
    renderEditor(ctx, bundle, ctx.openFile);
  }));
  renderEditor(ctx, bundle, ctx.openFile, issue && issue.path === ctx.openFile ? issue : null);
}

function renderEditor(ctx, bundle, path, issue = null) {
  const editor = ctx.view.querySelector('[data-editor]');
  const content = bundle.files[path];
  const edited = bundle.edited.includes(path);
  const fileIssues = ctx.build.issues.filter((i) => i.bundle === bundle.id && i.path === path);
  const head = `
    <div class="editor__bar">
      <span class="editor__path grow">${esc(bundle.folder)}/${esc(path)}</span>
      ${edited ? '<span class="tag tag--warn">editado</span>' : ''}
      ${typeof content === 'string' ? `
        <button class="btn btn--sm btn--ghost" data-copy>${icon('copy')} Copiar</button>
        ${edited ? `<button class="btn btn--sm btn--ghost" data-restore>${icon('undo')} Restaurar original</button>` : ''}
        <button class="btn btn--sm btn--primary" data-save>${icon('save')} Salvar</button>` : ''}
    </div>`;
  if (typeof content !== 'string') {
    const isPng = /\.png$/i.test(path);
    let url = '';
    if (isPng) {
      url = URL.createObjectURL(new Blob([content], { type: 'image/png' }));
      ctx.urls.push(url);
    }
    editor.innerHTML = `${head}
      ${isPng ? `<img class="preview-img" src="${url}" alt="Textura ${esc(path)}">
      <p class="hint">Texturas são imagens: pinte-as no editor de pixels da <a href="#/preview?id=${encodeURIComponent(ctx.pack.id)}">Pré-visualização 3D</a> (as mudanças entram no pack).</p>` : `<p class="muted">Arquivo binário (${fmtBytes(content.length)}).</p>`}`;
    return;
  }
  editor.innerHTML = `${head}
    <textarea spellcheck="false" aria-label="Conteúdo de ${esc(path)}" class="${fileIssues.some((i) => i.level !== 'warn') ? 'is-invalid' : ''}">${esc(content)}</textarea>
    <div data-editor-msg>${fileIssues.map((i) => `<div class="alert ${i.level === 'warn' ? 'alert--warn' : 'alert--danger'}">${icon('alert')}<div><p>${i.line > 1 || i.col > 1 ? `Linha ${i.line}, coluna ${i.col}: ` : ''}${esc(i.message)}</p></div></div>`).join('')}</div>`;
  const ta = editor.querySelector('textarea');
  const msgEl = editor.querySelector('[data-editor-msg]');
  const jsonLike = /\.(json|mcmeta|bbmodel)$/i.test(path);

  const goTo = (line, col) => {
    const lines = ta.value.split('\n');
    let pos = 0;
    for (let i = 0; i < Math.min(line - 1, lines.length); i += 1) pos += lines[i].length + 1;
    pos += Math.max(0, col - 1);
    ta.focus();
    ta.setSelectionRange(pos, pos + 1);
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18;
    ta.scrollTop = Math.max(0, (line - 4) * lh);
  };
  if (issue && (issue.line > 1 || issue.col > 1)) setTimeout(() => goTo(issue.line, issue.col), 50);

  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const s = ta.selectionStart;
      ta.setRangeText('  ', s, ta.selectionEnd, 'end');
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      editor.querySelector('[data-save]').click();
    }
  });
  editor.querySelector('[data-copy]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(ta.value);
      toast('Conteúdo copiado.');
    } catch {
      ta.select();
      toast('Selecionei o texto: use Ctrl+C para copiar.', 'warn');
    }
  });
  editor.querySelector('[data-save]').addEventListener('click', async () => {
    if (jsonLike) {
      const r = parseJsonDetailed(ta.value);
      if (!r.ok) {
        ta.classList.add('is-invalid');
        msgEl.innerHTML = `<div class="alert alert--danger">${icon('alert')}<div><p><b>Não salvei: JSON inválido.</b> Linha ${r.line}, coluna ${r.col}: ${esc(r.message)}</p></div></div>`;
        goTo(r.line, r.col);
        return;
      }
    }
    ctx.pack.overrides = { ...(ctx.pack.overrides || {}), [`${bundle.id}/${path}`]: ta.value };
    await persist(ctx);
    toast('Arquivo salvo. O pack foi revalidado.');
    await showResult(ctx, { keepScroll: true });
  });
  editor.querySelector('[data-restore]')?.addEventListener('click', async () => {
    const ok = await confirmDialog('Restaurar original?', 'A sua edição deste arquivo será descartada e o arquivo gerado pelo ForjaPack volta a valer.', 'Restaurar');
    if (!ok) return;
    const o = { ...(ctx.pack.overrides || {}) };
    delete o[`${bundle.id}/${path}`];
    ctx.pack.overrides = o;
    await persist(ctx);
    await showResult(ctx, { keepScroll: true });
  });
}
