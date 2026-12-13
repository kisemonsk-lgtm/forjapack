/**
 * Meus Packs — packs salvos neste navegador (IndexedDB).
 * Abrir, editar o plano, ver em 3D, duplicar, apagar, e backup/restauração em JSON.
 */
import { icon } from '../ui/icons.js';
import { esc, fmtDate, toast, confirmDialog, downloadBlob, debounce } from '../ui/dom.js';
import { listPacks, deletePack, duplicatePack, savePack, getPack, newId } from '../state/storage.js';
import { LOADER_NAMES } from '../services/planner.js';
import { itemThumb, blockThumb, mobThumb } from '../ui/thumbs.js';

function packCard(p) {
  const c = p.plan?.custom || { items: [], blocks: [], mobs: [] };
  const thumbs = [
    ...c.mobs.filter((x) => !x.removed).slice(0, 2).map((m) => mobThumb(m, p)),
    ...c.items.filter((x) => !x.removed).slice(0, 3).map((i) => itemThumb(i, p)),
    ...c.blocks.filter((x) => !x.removed).slice(0, 2).map((b) => blockThumb(b, p)),
  ].slice(0, 5);
  const mods = (p.plan?.mods || []).filter((m) => m.status === 'approved').length;
  const created = c.items.filter((x) => !x.removed).length + c.blocks.filter((x) => !x.removed).length + c.mobs.filter((x) => !x.removed).length;
  const java = p.edition === 'java';
  return `
    <article class="pack-card" data-id="${esc(p.id)}">
      ${thumbs.length ? `<div class="thumbs">${thumbs.map((t) => `<img src="${t}" alt="" width="40" height="40">`).join('')}</div>` : ''}
      <h3>${esc(p.name || 'Pack sem nome')}</h3>
      <div class="row" style="gap:6px">
        <span class="tag ${java ? 'tag--java' : 'tag--bedrock'}">${icon(java ? 'monitor' : 'phone')} ${java ? 'Java' : 'Bedrock'} ${esc(p.versionName || p.version)}</span>
        ${java && p.loader ? `<span class="tag">${esc(LOADER_NAMES[p.loader] || p.loader)}</span>` : ''}
        <span class="tag ${p.status === 'built' ? 'tag--ok' : 'tag--info'}">${p.status === 'built' ? 'Gerado' : 'Plano'}</span>
      </div>
      <p>${esc((p.description || p.plan?.summary || '').slice(0, 160))}${(p.description || '').length > 160 ? '…' : ''}</p>
      <div class="meta">
        <span>${icon('box')} ${mods} ${java ? 'mods' : 'addons'}</span>
        <span>${icon('sparkles')} ${created} criações</span>
        <span title="Última alteração">${icon('edit')} ${fmtDate(p.updatedAt)}</span>
      </div>
      <div class="actions">
        <a class="btn btn--sm btn--primary" href="#/criar?id=${encodeURIComponent(p.id)}">${icon(p.status === 'built' ? 'download' : 'edit')} ${p.status === 'built' ? 'Abrir e baixar' : 'Continuar'}</a>
        ${p.status === 'built' ? `<a class="btn btn--sm btn--ghost" href="#/criar?id=${encodeURIComponent(p.id)}&etapa=plano">${icon('edit')} Plano</a>` : ''}
        <a class="btn btn--sm btn--ghost" href="#/preview?id=${encodeURIComponent(p.id)}" title="Pré-visualização 3D">${icon('cube')} 3D</a>
        <button class="btn btn--sm btn--ghost btn--icon" data-dup title="Duplicar" aria-label="Duplicar ${esc(p.name)}">${icon('copy')}</button>
        <button class="btn btn--sm btn--ghost btn--icon" data-del title="Apagar" aria-label="Apagar ${esc(p.name)}">${icon('trash')}</button>
      </div>
    </article>`;
}

export async function render(el) {
  const state = { filter: 'all', query: '', packs: [] };
  el.innerHTML = `
    <div class="page-head row row--between" style="align-items:flex-end">
      <div>
        <h1>Meus Packs</h1>
        <p>Seus packs ficam salvos neste navegador. Faça um backup para levar para outro aparelho.</p>
      </div>
      <div class="row">
        <button class="btn btn--ghost btn--sm" data-import>${icon('upload')} Importar backup</button>
        <button class="btn btn--ghost btn--sm" data-export>${icon('download')} Exportar backup</button>
        <a class="btn btn--primary" href="#/criar">${icon('plus')} Criar pack</a>
        <input type="file" accept=".json,application/json" data-file class="hidden">
      </div>
    </div>
    <div class="row row--between" style="margin-bottom:var(--gap-4)">
      <div class="chips" role="tablist" aria-label="Filtrar por edição">
        <button class="chip is-selected" data-filter="all">Todos</button>
        <button class="chip" data-filter="java">${icon('monitor')} Java</button>
        <button class="chip" data-filter="bedrock">${icon('phone')} Bedrock</button>
      </div>
      <input class="input" type="search" placeholder="Buscar pelo nome…" aria-label="Buscar pack" data-search style="max-width:280px">
    </div>
    <div data-list></div>`;

  const listEl = el.querySelector('[data-list]');

  const draw = () => {
    const q = state.query.toLowerCase();
    const shown = state.packs.filter((p) => (state.filter === 'all' || p.edition === state.filter)
      && (!q || `${p.name} ${p.description}`.toLowerCase().includes(q)));
    if (!state.packs.length) {
      listEl.innerHTML = `
        <div class="card empty">${icon('box')}<h3>Nenhum pack ainda</h3>
          <p>Crie o seu primeiro pack: escolha a edição, a versão e descreva o que você quer.</p>
          <a class="btn btn--primary" href="#/criar">${icon('hammer')} Criar pack</a></div>`;
      return;
    }
    listEl.innerHTML = shown.length
      ? `<div class="packs-grid">${shown.map(packCard).join('')}</div>`
      : `<div class="empty">${icon('search')}<h3>Nada encontrado</h3><p>Nenhum pack combina com esse filtro.</p></div>`;
  };

  const load = async () => {
    state.packs = await listPacks();
    draw();
  };

  el.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => {
    state.filter = b.dataset.filter;
    el.querySelectorAll('[data-filter]').forEach((x) => x.classList.toggle('is-selected', x === b));
    draw();
  }));
  el.querySelector('[data-search]').addEventListener('input', debounce((e) => { state.query = e.target.value.trim(); draw(); }, 200));

  listEl.addEventListener('click', async (e) => {
    const card = e.target.closest('[data-id]');
    if (!card) return;
    const id = card.dataset.id;
    if (e.target.closest('[data-dup]')) {
      const copy = await duplicatePack(id);
      toast(`"${copy.name}" criado.`);
      await load();
    } else if (e.target.closest('[data-del]')) {
      const p = state.packs.find((x) => x.id === id);
      const ok = await confirmDialog('Apagar pack?', `"${p?.name}" será apagado deste navegador. Isso não pode ser desfeito (a não ser que você tenha um backup).`, 'Apagar', true);
      if (!ok) return;
      await deletePack(id);
      toast('Pack apagado.');
      await load();
    }
  });

  // Backup: todos os packs num arquivo JSON.
  el.querySelector('[data-export]').addEventListener('click', async () => {
    const packs = await listPacks();
    if (!packs.length) { toast('Não há packs para exportar.', 'warn'); return; }
    const data = { app: 'ForjaPack', format: 1, exportedAt: new Date().toISOString(), packs };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `forjapack-backup-${new Date().toISOString().slice(0, 10)}.json`);
    toast(`Backup com ${packs.length} pack(s) baixado.`);
  });
  const fileInput = el.querySelector('[data-file]');
  el.querySelector('[data-import]').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const list = Array.isArray(data?.packs) ? data.packs : (data?.edition && data?.plan ? [data] : null);
      if (!list) throw new Error('Este arquivo não é um backup do ForjaPack.');
      let imported = 0;
      for (const raw of list) {
        if (!raw || !['java', 'bedrock'].includes(raw.edition) || !raw.plan || !Array.isArray(raw.plan.mods)) continue;
        const pack = { ...raw };
        if (!pack.id || await getPack(pack.id)) {
          // Já existe um pack com esse id: importa como cópia (com UUIDs novos no Bedrock).
          if (pack.id) pack.name = `${pack.name} (importado)`;
          pack.id = newId();
          delete pack.uuids;
        }
        await savePack(pack);
        imported += 1;
      }
      if (!imported) throw new Error('Nenhum pack válido encontrado no arquivo.');
      toast(`${imported} pack(s) importado(s).`);
      await load();
    } catch (err) {
      toast(`Não foi possível importar: ${err.message}`, 'error', 6000);
    }
  });

  await load();
  return () => {};
}

