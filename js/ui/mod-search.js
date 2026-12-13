/**
 * Janela de busca de mods/addons (Modrinth e, com chave, CurseForge).
 * Usada pelos botões "Adicionar" e "Trocar" do plano.
 * Os resultados já vêm filtrados pela edição, versão e loader do pack.
 */
import { icon } from './icons.js';
import { esc, safeUrl, fmtCompact, openModal, toast, debounce } from './dom.js';
import { searchProjects, CATEGORY_PT } from '../services/modrinth.js';
import { hasCurseForge, searchCurseForge } from '../services/curseforge.js';

const LOADER_NAMES = { forge: 'Forge', neoforge: 'NeoForge', fabric: 'Fabric' };

/** Linha de resultado (mesma aparência na Biblioteca e no plano). */
export function projectRow(p, { actionLabel = 'Adicionar', actionIcon = 'plus', disabled = false, extra = '' } = {}) {
  const cats = (p.categories || []).slice(0, 3).map((c) => `<span class="tag">${esc(CATEGORY_PT[c] || c)}</span>`).join('');
  return `
    <div class="item" data-id="${esc(p.id)}">
      <div class="item__icon">${p.icon ? `<img src="${esc(safeUrl(p.icon))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : icon('box')}</div>
      <div class="item__body">
        <div class="item__title"><a href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener">${esc(p.title)}</a>
          <span class="tag ${p.license?.redistributable ? 'tag--ok' : 'tag--warn'}" title="${esc(p.license?.label || '')}">${p.license?.redistributable ? 'Pode ir no arquivo' : 'Só link'}</span>
          ${cats}</div>
        <div class="item__meta">
          <span>${icon('download')} ${fmtCompact(p.downloads)}</span>
          ${p.author ? `<span>${icon('users')} ${esc(p.author)}</span>` : ''}
          <span>${icon('external')} ${p.source === 'modrinth' ? 'Modrinth' : 'CurseForge'}</span>
        </div>
        <div class="item__reason">${esc(p.description)}</div>
        ${extra}
      </div>
      <div class="item__actions">
        <button class="btn btn--sm ${disabled ? '' : 'btn--primary'}" data-pick="${esc(p.id)}" ${disabled ? 'disabled' : ''}>${icon(actionIcon)} ${esc(actionLabel)}</button>
      </div>
    </div>`;
}

/**
 * @param {{input:{edition,version,loader}, title?:string, initialQuery?:string, actionLabel?:string,
 *          excludeIds?:string[], onPick:(project)=>Promise<void>}} o
 */
export function openModSearch(o) {
  const { input } = o;
  const java = input.edition === 'java';
  const cf = hasCurseForge();
  const body = document.createElement('div');
  body.className = 'stack';
  body.innerHTML = `
    <p class="hint">${java
    ? `Só aparecem projetos com versão para o <b>Minecraft Java ${esc(input.version)}</b> + <b>${esc(LOADER_NAMES[input.loader] || '')}</b>.`
    : `Addons prontos do Bedrock vêm do CurseForge (o Modrinth não hospeda Bedrock).`}</p>
    <div class="input-group">
      <input class="input" type="search" placeholder="${java ? 'Buscar mods (ex.: minimapa, dragões, Create)…' : 'Buscar addons (ex.: móveis, armas)…'}" value="${esc(o.initialQuery || '')}" aria-label="Buscar">
      ${java ? `<select class="select" data-type aria-label="Tipo" style="max-width:160px">
        <option value="mod">Mods</option><option value="resourcepack">Resource packs</option><option value="shader">Shaders</option><option value="datapack">Datapacks</option>
      </select>` : ''}
      ${java && cf ? '<select class="select" data-source aria-label="Fonte" style="max-width:150px"><option value="modrinth">Modrinth</option><option value="curseforge">CurseForge</option></select>' : ''}
    </div>
    <div class="item-list" data-results></div>
    <div class="center"><button class="btn btn--ghost hidden" data-more>Carregar mais</button></div>`;

  const modal = openModal({ title: o.title || 'Adicionar mod', body, wide: true });
  const q = body.querySelector('input');
  const typeSel = body.querySelector('[data-type]');
  const srcSel = body.querySelector('[data-source]');
  const results = body.querySelector('[data-results]');
  const more = body.querySelector('[data-more]');
  const exclude = new Set(o.excludeIds || []);
  let offset = 0;
  let token = 0;
  let hits = [];

  if (!java && !cf) {
    results.innerHTML = `<div class="alert alert--warn">${icon('alert')}<div><p><b>Falta a chave do CurseForge.</b> Sem ela não dá para buscar addons prontos do Bedrock — mas o ForjaPack continua criando itens, blocos e criaturas do zero.</p><p><a href="#/config" data-close-link>Adicionar chave nas Configurações</a></p></div></div>`;
    q.disabled = true;
    results.querySelector('[data-close-link]').addEventListener('click', () => modal.close());
    return modal;
  }

  async function run(reset) {
    const my = ++token;
    if (reset) { offset = 0; hits = []; results.innerHTML = '<div class="spinner" role="status" aria-label="Buscando"></div>'; }
    more.classList.add('hidden');
    try {
      const source = !java ? 'curseforge' : (srcSel?.value || 'modrinth');
      const projectType = typeSel?.value || (java ? 'mod' : 'addon');
      const r = source === 'curseforge'
        ? await searchCurseForge({ query: q.value.trim(), edition: input.edition, version: input.version, loader: input.loader, projectType, limit: 20, offset })
        : await searchProjects({ query: q.value.trim(), version: input.version, loader: input.loader, projectType, index: q.value.trim() ? 'relevance' : 'downloads', limit: 20, offset });
      if (my !== token) return;
      hits = reset ? r.hits : [...hits, ...r.hits];
      offset += r.hits.length;
      if (!hits.length) {
        results.innerHTML = `<div class="empty">${icon('search')}<h3>Nada encontrado</h3><p>Tente outras palavras (em inglês costuma achar mais).</p></div>`;
        return;
      }
      results.innerHTML = hits.map((p) => projectRow(p, { actionLabel: exclude.has(p.id) ? 'Já está no pack' : (o.actionLabel || 'Adicionar'), disabled: exclude.has(p.id) })).join('');
      more.classList.toggle('hidden', offset >= r.total || r.hits.length < 20);
    } catch (err) {
      if (my !== token) return;
      results.innerHTML = `<div class="alert alert--danger">${icon('alert')}<div><p>Não foi possível buscar: ${esc(err.message)}</p></div></div>`;
    }
  }

  results.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pick]');
    if (!b) return;
    const project = hits.find((h) => h.id === b.dataset.pick);
    if (!project) return;
    b.classList.add('is-loading');
    b.disabled = true;
    try {
      await o.onPick(project);
      modal.close();
    } catch (err) {
      toast(err.message, 'error', 6000);
      b.classList.remove('is-loading');
      b.disabled = false;
    }
  });
  q.addEventListener('input', debounce(() => run(true), 400));
  typeSel?.addEventListener('change', () => run(true));
  srcSel?.addEventListener('change', () => run(true));
  more.addEventListener('click', () => run(false));
  run(true);
  return modal;
}
