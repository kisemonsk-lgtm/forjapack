/**
 * Biblioteca — busca mods (Java) e addons (Bedrock) por edição, versão, loader, tipo e categoria.
 * Java: Modrinth (grátis, sem chave) ou CurseForge (com chave).
 * Bedrock: CurseForge (o Modrinth não hospeda addons do Bedrock).
 * Qualquer resultado pode ser adicionado a um pack salvo compatível.
 */
import { icon } from '../ui/icons.js';
import { esc, openModal, toast, debounce, fmtNumber } from '../ui/dom.js';
import { getJavaVersions, getBedrockVersions } from '../services/versions.js';
import { searchProjects, getCategories, CATEGORY_PT } from '../services/modrinth.js';
import { hasCurseForge, searchCurseForge } from '../services/curseforge.js';
import { mcpedlSearchUrl } from '../services/links.js';
import { addProjectToPlan, LOADER_NAMES } from '../services/planner.js';
import { listPacks, savePack } from '../state/storage.js';
import { projectRow } from '../ui/mod-search.js';

const TYPES_JAVA = { mod: 'Mods', resourcepack: 'Resource packs', shader: 'Shaders', datapack: 'Datapacks' };
const SORTS = { relevance: 'Relevância', downloads: 'Mais baixados', follows: 'Mais seguidos', newest: 'Mais novos', updated: 'Atualizados' };
const SKIP_CATS = new Set(['forge', 'fabric', 'neoforge', 'quilt', 'liteloader', 'modloader', 'rift', 'bukkit', 'paper', 'purpur', 'spigot', 'sponge', 'folia', 'velocity', 'waterfall', 'bungeecord', 'datapack', 'minecraft', 'iris', 'optifine', 'canvas', 'vanilla']);

export async function render(el, params) {
  const saved = JSON.parse(sessionStorage.getItem('fp-lib') || '{}');
  const state = {
    edition: params.edicao === 'bedrock' ? 'bedrock' : (params.edicao === 'java' ? 'java' : (saved.edition || 'java')),
    version: saved.version || '',
    loader: saved.loader || '',
    type: saved.type || 'mod',
    source: saved.source || 'modrinth',
    category: '',
    sort: 'downloads',
    query: params.q || '',
    offset: 0,
    hits: [],
    total: 0,
    token: 0,
    javaVersions: [],
  };
  const remember = () => sessionStorage.setItem('fp-lib', JSON.stringify({ edition: state.edition, version: state.version, loader: state.loader, type: state.type, source: state.source }));

  el.innerHTML = `
    <div class="page-head">
      <h1>Biblioteca</h1>
      <p>Procure mods e addons prontos, filtrados por edição, versão e loader. Clique em "Adicionar a um pack" para colocar no plano de um pack salvo — compatibilidade, dependências e licença são conferidas na hora.</p>
    </div>
    <div class="lib-layout">
      <aside class="lib-filters card card--tight" aria-label="Filtros">
        <div class="field">
          <span class="label">Edição</span>
          <div class="chips" data-ed>
            <button class="chip" data-edition="java">${icon('monitor')} Java</button>
            <button class="chip" data-edition="bedrock">${icon('phone')} Bedrock</button>
          </div>
        </div>
        <div class="field"><label for="lib-version">Versão</label><select id="lib-version" class="select"></select></div>
        <div class="field" data-java-only><label for="lib-loader">Loader</label>
          <select id="lib-loader" class="select"><option value="">Qualquer loader</option>${Object.entries(LOADER_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
        <div class="field" data-java-only><label for="lib-type">Tipo</label>
          <select id="lib-type" class="select">${Object.entries(TYPES_JAVA).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
        <div class="field" data-java-only><label for="lib-source">Fonte</label>
          <select id="lib-source" class="select"><option value="modrinth">Modrinth (grátis)</option><option value="curseforge" ${hasCurseForge() ? '' : 'disabled'}>CurseForge${hasCurseForge() ? '' : ' (precisa de chave)'}</option></select></div>
        <div class="field" data-cats-field>
          <span class="label">Categoria</span>
          <div class="lib-cats" data-cats></div>
        </div>
      </aside>
      <section>
        <div class="lib-toolbar">
          <div class="input-group">
            <input class="input" type="search" placeholder="Buscar (ex.: minimapa, dragões, otimização)…" aria-label="Buscar" data-q value="${esc(state.query)}">
          </div>
          <select class="select" data-sort aria-label="Ordenar" style="max-width:190px">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}" ${k === state.sort ? 'selected' : ''}>${v}</option>`).join('')}</select>
        </div>
        <p class="hint" data-count style="margin:0 0 var(--gap-3)"></p>
        <div class="lib-results item-list" data-results></div>
        <div class="center" style="margin-top:var(--gap-4)"><button class="btn btn--ghost hidden" data-more>Carregar mais</button></div>
      </section>
    </div>`;

  const $ = (s) => el.querySelector(s);
  const versionSel = $('#lib-version');
  const loaderSel = $('#lib-loader');
  const typeSel = $('#lib-type');
  const sourceSel = $('#lib-source');
  const results = $('[data-results]');
  const more = $('[data-more]');
  const count = $('[data-count]');
  let categories = [];

  const source = () => (state.edition === 'bedrock' ? 'curseforge' : state.source);

  async function fillVersions() {
    if (state.edition === 'java') {
      if (!state.javaVersions.length) state.javaVersions = (await getJavaVersions()).versions.filter((v) => v.type === 'release').map((v) => v.id);
      versionSel.innerHTML = `<option value="">Qualquer versão</option>${state.javaVersions.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}`;
    } else {
      versionSel.innerHTML = `<option value="">Qualquer versão</option>${getBedrockVersions().map((v) => `<option value="${esc(v.engine)}">${esc(v.name)}</option>`).join('')}`;
    }
    if (![...versionSel.options].some((o) => o.value === state.version)) state.version = '';
    versionSel.value = state.version;
  }

  async function fillCategories() {
    const box = $('[data-cats]');
    const field = $('[data-cats-field]');
    if (source() !== 'modrinth') {
      field.classList.add('hidden');
      state.category = '';
      return;
    }
    field.classList.remove('hidden');
    if (!categories.length) {
      try { categories = await getCategories(); } catch { categories = []; }
    }
    const list = categories.filter((c) => c.project_type === state.type && !SKIP_CATS.has(c.name) && c.header !== 'resolutions');
    box.innerHTML = `<button class="chip ${state.category ? '' : 'is-selected'}" data-cat="">Todas</button>${list
      .map((c) => `<button class="chip ${state.category === c.name ? 'is-selected' : ''}" data-cat="${esc(c.name)}">${esc(CATEGORY_PT[c.name] || c.name.replace(/-/g, ' '))}</button>`).join('')}`;
  }

  function syncControls() {
    el.querySelectorAll('[data-edition]').forEach((b) => b.classList.toggle('is-selected', b.dataset.edition === state.edition));
    el.querySelectorAll('[data-java-only]').forEach((f) => f.classList.toggle('hidden', state.edition !== 'java'));
    loaderSel.value = state.loader;
    typeSel.value = state.type;
    if (state.source === 'curseforge' && !hasCurseForge()) state.source = 'modrinth';
    sourceSel.value = state.source;
  }

  /** Bedrock: atalho para buscar o mesmo termo no MCPEDL (sem API pública: abre o site). */
  function mcpedlBox() {
    const q = state.query.trim();
    return `<div class="sites-box">
      <div class="sites-box__head">${icon('search')}<div>
        <b>Addons do MCPEDL</b>
        <p class="hint">O MCPEDL não deixa outros sites lerem a busca dele, então ela abre no próprio site. Achou um addon? Copie o link da página, abra o pack em <a href="#/meus-packs">Meus Packs</a> e use <b>Addons prontos → Colar link</b>.</p>
      </div></div>
      <div class="row"><a class="btn btn--sm" href="${esc(mcpedlSearchUrl(q))}" target="_blank" rel="noopener">${icon('external')} ${q ? `Buscar "${esc(q)}" no MCPEDL` : 'Abrir os addons do MCPEDL'}</a></div>
    </div>`;
  }

  async function search(reset = true) {
    const my = ++state.token;
    if (reset) {
      state.offset = 0;
      state.hits = [];
      results.innerHTML = '<div class="spinner" role="status" aria-label="Buscando"></div>';
      count.textContent = '';
    }
    more.classList.add('hidden');
    if (source() === 'curseforge' && !hasCurseForge()) {
      results.innerHTML = `${mcpedlBox()}<div class="alert alert--warn">${icon('alert')}<div><p><b>A busca automática de addons do Bedrock usa o CurseForge</b>, que exige uma chave gratuita de API. Com ela, você busca e adiciona addons aqui mesmo.</p><p><a class="btn btn--sm btn--primary" href="#/config">${icon('key')} Adicionar chave do CurseForge</a> <a class="btn btn--sm btn--ghost" href="#/ajuda">Como conseguir a chave</a></p><p class="hint">Sem a chave, o ForjaPack continua criando itens, blocos e criaturas do zero no Criador.</p></div></div>`;
      return;
    }
    try {
      const q = state.query.trim();
      const r = source() === 'curseforge'
        ? await searchCurseForge({ query: q, edition: state.edition, version: state.version, loader: state.loader, projectType: state.type, limit: 20, offset: state.offset })
        : await searchProjects({
          query: q,
          version: state.version,
          loader: state.loader,
          projectType: state.type,
          categories: state.category ? [state.category] : [],
          index: q && state.sort === 'downloads' ? 'relevance' : state.sort,
          limit: 20,
          offset: state.offset,
        });
      if (my !== state.token) return;
      state.hits = reset ? r.hits : [...state.hits, ...r.hits];
      state.total = r.total;
      state.offset += r.hits.length;
      count.textContent = `${fmtNumber(state.total)} resultado(s) em ${source() === 'curseforge' ? 'CurseForge' : 'Modrinth'}${state.version ? ` para ${state.edition === 'java' ? 'Java' : 'Bedrock'} ${state.version}` : ''}${state.loader && state.edition === 'java' ? ` + ${LOADER_NAMES[state.loader]}` : ''}.`;
      if (!state.hits.length) {
        results.innerHTML = `${state.edition === 'bedrock' ? mcpedlBox() : ''}<div class="empty">${icon('search')}<h3>Nada encontrado</h3><p>Tente outras palavras (em inglês costuma achar mais) ou remova filtros.</p></div>`;
        return;
      }
      results.innerHTML = (state.edition === 'bedrock' ? mcpedlBox() : '') + state.hits.map((p) => projectRow(p, { actionLabel: 'Adicionar a um pack' })).join('');
      more.classList.toggle('hidden', state.offset >= state.total || r.hits.length < 20);
    } catch (err) {
      if (my !== state.token) return;
      results.innerHTML = `${state.edition === 'bedrock' ? mcpedlBox() : ''}<div class="alert alert--danger">${icon('alert')}<div><p>Não foi possível buscar: ${esc(err.message)}</p><button class="btn btn--sm" data-retry>${icon('refresh')} Tentar de novo</button></div></div>`;
      results.querySelector('[data-retry]').addEventListener('click', () => search(true));
    }
  }

  /** Escolhe um pack compatível e adiciona o projeto ao plano dele. */
  async function addToPack(project) {
    const packs = (await listPacks()).filter((p) => p.edition === state.edition && p.plan);
    const body = document.createElement('div');
    body.className = 'stack';
    if (!packs.length) {
      body.innerHTML = `<p>Você ainda não tem packs ${state.edition === 'java' ? 'Java' : 'Bedrock'}. Crie um pack primeiro e depois volte aqui (ou use o botão "Adicionar mod" dentro do plano).</p><a class="btn btn--primary" href="#/criar?edicao=${state.edition}">${icon('hammer')} Criar pack</a>`;
      const m = openModal({ title: `Adicionar ${project.title}`, body });
      body.querySelector('a').addEventListener('click', () => m.close());
      return;
    }
    body.innerHTML = `
      <p class="hint">O ForjaPack procura a versão de <b>${esc(project.title)}</b> compatível com cada pack e adiciona as dependências necessárias.</p>
      <div class="item-list">${packs.map((p) => `
        <div class="item" data-pack="${esc(p.id)}">
          <div class="item__icon">${icon(p.edition === 'java' ? 'monitor' : 'phone')}</div>
          <div class="item__body"><div class="item__title">${esc(p.name)}</div>
            <div class="item__meta"><span>${p.edition === 'java' ? `Java ${esc(p.version)} · ${esc(LOADER_NAMES[p.loader] || '')}` : `Bedrock ${esc(p.versionName || p.version)}`}</span><span>${(p.plan.mods || []).filter((m) => m.status === 'approved').length} mods/addons</span></div></div>
          <div class="item__actions"><button class="btn btn--sm btn--primary" data-choose>${icon('plus')} Adicionar</button></div>
        </div>`).join('')}</div>`;
    const modal = openModal({ title: `Adicionar ${project.title} a…`, body, wide: true });
    body.querySelectorAll('[data-pack]').forEach((row) => row.querySelector('[data-choose]').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const pack = packs.find((p) => p.id === row.dataset.pack);
      btn.classList.add('is-loading');
      btn.disabled = true;
      try {
        const input = { edition: pack.edition, version: pack.version, versionName: pack.versionName, loader: pack.loader, loaderVersion: pack.loaderVersion };
        const { entry, warnings } = await addProjectToPlan(pack.plan, project, input, { reason: 'Adicionado por você pela Biblioteca.' });
        const have = new Set(pack.plan.warnings.map((w) => w.text));
        warnings.forEach((w) => { if (!have.has(w.text)) pack.plan.warnings.push(w); });
        await savePack(pack);
        modal.close();
        toast(`${entry.title} (${entry.version.versionNumber}) adicionado a "${pack.name}".`);
      } catch (err) {
        toast(err.message, 'error', 6000);
        btn.classList.remove('is-loading');
        btn.disabled = false;
      }
    }));
  }

  // Eventos
  el.querySelector('[data-ed]').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-edition]');
    if (!b || b.dataset.edition === state.edition) return;
    state.edition = b.dataset.edition;
    state.version = '';
    state.type = state.edition === 'java' ? 'mod' : 'addon';
    state.category = '';
    remember();
    syncControls();
    await fillVersions();
    await fillCategories();
    search(true);
  });
  versionSel.addEventListener('change', () => { state.version = versionSel.value; remember(); search(true); });
  loaderSel.addEventListener('change', () => { state.loader = loaderSel.value; remember(); search(true); });
  typeSel.addEventListener('change', async () => { state.type = typeSel.value; state.category = ''; remember(); await fillCategories(); search(true); });
  sourceSel.addEventListener('change', async () => { state.source = sourceSel.value; remember(); await fillCategories(); search(true); });
  $('[data-cats]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    state.category = b.dataset.cat;
    el.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('is-selected', x === b));
    search(true);
  });
  $('[data-q]').addEventListener('input', debounce((e) => { state.query = e.target.value; search(true); }, 400));
  $('[data-sort]').addEventListener('change', (e) => { state.sort = e.target.value; search(true); });
  more.addEventListener('click', () => search(false));
  results.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick]');
    if (!b) return;
    const project = state.hits.find((h) => h.id === b.dataset.pick);
    if (project) addToPack(project);
  });

  if (state.edition === 'bedrock') state.type = 'addon';
  else if (!TYPES_JAVA[state.type]) state.type = 'mod';
  syncControls();
  await fillVersions();
  await fillCategories();
  search(true);
  return () => { state.token += 1; };
}
