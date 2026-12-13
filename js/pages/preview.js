/**
 * Pré-visualização 3D — criaturas, blocos e itens do pack em three.js,
 * editor de pixels das texturas (salvo no pack) e download dos modelos
 * (.bbmodel para o Blockbench, .geo.json do Bedrock e PNG).
 */
import { icon } from '../ui/icons.js';
import { esc, toast, downloadBlob, safeFileName, confirmDialog } from '../ui/dom.js';
import { listPacks, getPack, savePack } from '../state/storage.js';
import { buildAssets } from '../generators/assets.js';
import { effectiveCustom } from '../generators/index.js';
import { toBbmodel, toBedrockGeometry, blockBbmodel, cubeFaceRects } from '../generators/models.js';
import { itemTexture, blockTexture, entityTexture, blockRenderMethod } from '../generators/textures.js';
import { PixelImage, decodeImageFile, hexToRgb, rgbToHex } from '../generators/png.js';
import { THEMES } from '../data/themes.js';
import { sanitizeCustom } from '../services/sanitize.js';
import { ITEM_KIND_PT, BLOCK_STYLE_PT, MOB_MODEL_PT, BEHAVIOR_PT } from '../data/labels.js';

const DEMO_ID = '__demo';
const BASE_COLORS = ['#000000', '#ffffff', '#7f8c8d', '#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#10b981', '#2980b9', '#8e44ad', '#ff7aa8', '#6b4a2b'];

/** Pack de demonstração (conteúdo dos temas Dragões e Magia), para quem ainda não criou nada. */
function demoPack() {
  const pick = THEMES.filter((t) => ['dragoes', 'magia', 'medieval'].includes(t.id));
  const raw = { items: [], blocks: [], mobs: [], recipes: [] };
  pick.forEach((t) => {
    raw.items.push(...t.custom.items);
    raw.blocks.push(...t.custom.blocks);
    raw.mobs.push(...t.custom.mobs);
  });
  const { custom } = sanitizeCustom(raw, { edition: 'bedrock', version: '1.26.70' });
  return { id: DEMO_ID, name: 'Demonstração', edition: 'bedrock', version: '1.26.70', plan: { custom, namespace: 'fp_demo', mods: [] }, textures: {} };
}

/** Redimensiona (vizinho mais próximo) para o tamanho exato da textura. */
function resample(img, w, h) {
  if (img.width === w && img.height === h) return img;
  const out = new PixelImage(w, h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) out.set(x, y, img.get(Math.floor((x * img.width) / w), Math.floor((y * img.height) / h)));
  }
  return out;
}

export async function render(el, params) {
  const packs = await listPacks();
  const state = {
    pack: null,
    entries: [],
    current: null,
    img: null,
    undo: [],
    tool: 'pencil',
    color: '#10b981',
    dirty: false,
    viewer: null,
    alive: true,
  };

  el.innerHTML = `
    <div class="page-head">
      <h1>Pré-visualização 3D</h1>
      <p>Veja em 3D as criaturas, os blocos e os itens criados para o pack, pinte as texturas pixel a pixel e baixe os modelos para abrir no Blockbench.</p>
    </div>
    <div class="row" style="margin-bottom:var(--gap-4);align-items:flex-end">
      <div class="field" style="min-width:260px;flex:1 1 260px;max-width:460px">
        <label for="pv-pack">Pack</label>
        <select id="pv-pack" class="select">
          ${packs.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} — ${p.edition === 'java' ? 'Java' : 'Bedrock'} ${esc(p.versionName || p.version)}</option>`).join('')}
          <option value="${DEMO_ID}">Demonstração (exemplos do ForjaPack)</option>
        </select>
      </div>
      <a class="btn btn--ghost" data-open-pack href="#/criar">${icon('edit')} Abrir no criador</a>
    </div>
    <div class="preview-layout">
      <aside class="model-list" data-models aria-label="Conteúdo do pack"></aside>
      <section class="stack">
        <div class="viewer-wrap" data-viewer>
          <div class="viewer-tools">
            <button class="btn btn--sm btn--icon" data-rotate title="Girar sozinho" aria-pressed="true" aria-label="Girar sozinho">${icon('rotate')}</button>
            <button class="btn btn--sm btn--icon" data-animate title="Animar" aria-pressed="true" aria-label="Animar">${icon('play')}</button>
            <button class="btn btn--sm btn--icon" data-reset title="Centralizar" aria-label="Centralizar">${icon('refresh')}</button>
            <button class="btn btn--sm btn--icon" data-shot title="Salvar imagem" aria-label="Salvar imagem">${icon('image')}</button>
          </div>
          <div class="viewer-hint">Arraste para girar · role ou use dois dedos para zoom</div>
        </div>
        <div class="card card--tight" data-info></div>
        <div class="card" data-editor></div>
      </section>
    </div>`;

  const sel = el.querySelector('#pv-pack');
  const modelsEl = el.querySelector('[data-models]');
  const infoEl = el.querySelector('[data-info]');
  const editorEl = el.querySelector('[data-editor]');
  const viewerEl = el.querySelector('[data-viewer]');
  const openLink = el.querySelector('[data-open-pack]');

  // O three.js (≈750 KB) só é carregado quando esta página abre.
  try {
    const { ModelViewer } = await import('../viewer/viewer.js');
    if (!state.alive) return undefined;
    state.viewer = new ModelViewer(viewerEl);
  } catch (err) {
    viewerEl.insertAdjacentHTML('beforeend', `<div class="empty">${icon('alert')}<h3>3D indisponível</h3><p>${esc(err.message)}</p></div>`);
  }

  const v = () => state.viewer;
  el.querySelector('[data-rotate]').addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', String(on));
    v()?.setAutoRotate(on);
  });
  el.querySelector('[data-animate]').addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', String(on));
    v()?.setAnimate(on);
  });
  el.querySelector('[data-reset]').addEventListener('click', () => v()?.frame());
  el.querySelector('[data-shot]').addEventListener('click', async () => {
    if (!v() || !state.current) return;
    const blob = await v().screenshot();
    if (blob) downloadBlob(blob, `${safeFileName(state.current.name, 'modelo')}-3d.png`);
  });

  /* ---------- Carregar pack ---------- */

  async function loadPack(id) {
    if (state.dirty && !(await confirmDialog('Descartar pintura?', 'Você tem mudanças na textura que não foram salvas.', 'Descartar', true))) {
      sel.value = state.pack?.id || DEMO_ID;
      return;
    }
    state.dirty = false;
    state.pack = id === DEMO_ID ? demoPack() : (await getPack(id)) || demoPack();
    sel.value = state.pack.id;
    openLink.classList.toggle('hidden', state.pack.id === DEMO_ID);
    openLink.href = `#/criar?id=${encodeURIComponent(state.pack.id)}`;
    if (state.pack.id !== DEMO_ID) history.replaceState(null, '', `#/preview?id=${encodeURIComponent(state.pack.id)}`);
    buildEntries();
    drawList();
    const first = state.entries.find((x) => x.type === 'mob') || state.entries[0];
    if (first) select(first.key);
    else {
      infoEl.innerHTML = '';
      editorEl.innerHTML = '';
      v()?.clear();
    }
  }

  function buildEntries() {
    const pack = state.pack;
    const custom = effectiveCustom(pack.plan?.custom || {});
    const assets = buildAssets(custom, pack.textures || {}, pack.edition);
    state.entries = [
      ...assets.mobs.map((m) => ({
        type: 'mob', key: m.key, id: m.mob.id, name: m.mob.name, data: m.mob, model: m.model, texture: m.texture, edited: m.edited,
        sub: `${MOB_MODEL_PT[m.mob.model]} · ${BEHAVIOR_PT[m.mob.behavior]}`, original: () => entityTexture(m.mob, m.model),
      })),
      ...assets.blocks.map((b) => ({
        type: 'block', key: b.key, id: b.block.id, name: b.block.name, data: b.block, texture: b.texture, edited: b.edited,
        sub: `Bloco · ${BLOCK_STYLE_PT[b.block.style] || b.block.style}`, original: () => blockTexture(b.block),
      })),
      ...assets.items.map((i) => ({
        type: 'item', key: i.key, id: i.item.id, name: i.item.name, data: i.item, texture: i.texture, edited: i.edited,
        sub: ITEM_KIND_PT[i.item.kind], original: () => itemTexture(i.item),
      })),
    ];
  }

  function thumbOf(e) {
    if (e.type !== 'mob') return e.texture.toDataURL();
    const head = e.model.bones.flatMap((b) => b.cubes).find((c) => c.face);
    if (!head) return e.texture.toDataURL();
    const [x0, y0, w, h] = cubeFaceRects(head).north.map((n) => Math.round(n));
    const out = new PixelImage(w, h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) out.set(x, y, e.texture.get(x0 + x, y0 + y));
    return out.toDataURL();
  }

  function drawList() {
    if (!state.entries.length) {
      modelsEl.innerHTML = `<div class="empty" style="padding:24px 12px">${icon('cube')}<h3>Nada para mostrar</h3><p>Este pack não tem itens, blocos nem criaturas criados do zero.</p></div>`;
      return;
    }
    const groups = [['mob', 'Criaturas'], ['block', 'Blocos'], ['item', 'Itens']];
    modelsEl.innerHTML = groups.map(([type, label]) => {
      const list = state.entries.filter((e) => e.type === type);
      if (!list.length) return '';
      return `<p class="model-group">${label}</p>${list.map((e) => `
        <button class="model-btn ${state.current?.key === e.key ? 'is-active' : ''}" data-key="${esc(e.key)}">
          <img src="${thumbOf(e)}" alt="" width="32" height="32">
          <span><b>${esc(e.name)}</b><small>${esc(e.sub)}${e.edited ? ' · pintado' : ''}</small></span>
        </button>`).join('')}`;
    }).join('');
  }

  modelsEl.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-key]');
    if (!b || b.dataset.key === state.current?.key) return;
    if (state.dirty && !(await confirmDialog('Descartar pintura?', 'Você tem mudanças na textura que não foram salvas.', 'Descartar', true))) return;
    state.dirty = false;
    select(b.dataset.key);
  });

  function select(key) {
    const e = state.entries.find((x) => x.key === key);
    if (!e) return;
    state.current = e;
    state.img = e.texture.clone();
    state.undo = [];
    modelsEl.querySelectorAll('[data-key]').forEach((b) => b.classList.toggle('is-active', b.dataset.key === key));
    show3d();
    drawInfo();
    drawEditor();
  }

  function show3d() {
    const e = state.current;
    if (!v() || !e) return;
    if (e.type === 'mob') v().showMob(e.model, state.img);
    else if (e.type === 'block') v().showBlock(state.img, blockRenderMethod(e.data.style) !== 'opaque');
    else v().showItem(state.img);
  }

  /* ---------- Informações e downloads ---------- */

  function drawInfo() {
    const e = state.current;
    const ns = state.pack.plan?.namespace || 'fp_pack';
    const java = state.pack.edition === 'java';
    let note = '';
    if (e.type === 'mob' && java) note = 'No Java, a criatura usa o visual do mob original do jogo; este modelo serve para o resource pack do Bedrock e para abrir no Blockbench.';
    if (e.type === 'block' && java) note = 'No Java, blocos novos vêm no esqueleto de mod.';
    infoEl.innerHTML = `
      <div class="row row--between">
        <div><h3 style="margin:0">${esc(e.name)}</h3><p class="hint" style="margin:2px 0 0">${esc(e.sub)} · textura ${e.texture.width}×${e.texture.height} · <span class="mono">${esc(ns)}:${esc(e.id)}</span></p></div>
        <div class="row">
          ${e.type !== 'item' ? `<button class="btn btn--sm" data-dl="bbmodel">${icon('download')} .bbmodel</button>` : ''}
          ${e.type === 'mob' ? `<button class="btn btn--sm" data-dl="geo">${icon('download')} .geo.json</button>` : ''}
          <button class="btn btn--sm" data-dl="png">${icon('download')} Textura PNG</button>
        </div>
      </div>
      ${note ? `<p class="hint" style="margin:8px 0 0">${esc(note)}</p>` : ''}`;
    infoEl.querySelectorAll('[data-dl]').forEach((b) => b.addEventListener('click', () => {
      const name = safeFileName(e.id, 'modelo');
      const json = (o) => new Blob([`${JSON.stringify(o, null, 2)}\n`], { type: 'application/json' });
      if (b.dataset.dl === 'png') downloadBlob(new Blob([state.img.toPNG()], { type: 'image/png' }), `${name}.png`);
      else if (b.dataset.dl === 'geo') downloadBlob(json(toBedrockGeometry(e.model, ns, e.id)), `${name}.geo.json`);
      else if (e.type === 'mob') downloadBlob(json(toBbmodel(e.model, { ns, id: e.id, name: e.name, textureDataUrl: state.img.toDataURL() })), `${name}.bbmodel`);
      else downloadBlob(json(blockBbmodel({ id: e.id, name: e.name, textureDataUrl: state.img.toDataURL() })), `${name}.bbmodel`);
    }));
  }

  /* ---------- Editor de pixels ---------- */

  function paletteFromImage(img) {
    const counts = new Map();
    for (let i = 0; i < img.data.length; i += 4) {
      if (img.data[i + 3] < 128) continue;
      const hex = rgbToHex([img.data[i], img.data[i + 1], img.data[i + 2]]);
      counts.set(hex, (counts.get(hex) || 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([h]) => h);
    return [...new Set([...top, ...BASE_COLORS])].slice(0, 24);
  }

  function drawEditor() {
    const e = state.current;
    const img = state.img;
    const demo = state.pack.id === DEMO_ID;
    const zoom = Math.max(2, Math.min(24, Math.floor(448 / Math.max(img.width, img.height))));
    const palette = paletteFromImage(img);
    if (!palette.includes(state.color)) state.color = palette[0] || '#10b981';
    editorEl.innerHTML = `
      <div class="card__head">
        <h2>${icon('pencil')} Pintar textura</h2>
        <span class="hint">${demo ? 'Na demonstração as mudanças não são salvas.' : 'Salve para usar a textura nova no pack.'}</span>
      </div>
      <div class="pixel-editor">
        <div class="pixel-canvas-wrap"><canvas data-canvas width="${img.width * zoom}" height="${img.height * zoom}" style="width:${img.width * zoom}px;height:${img.height * zoom}px" aria-label="Textura ${esc(e.name)}"></canvas></div>
        <div class="stack">
          <div class="tool-row" role="toolbar" aria-label="Ferramentas">
            ${[['pencil', 'pencil', 'Lápis'], ['eraser', 'eraser', 'Borracha'], ['bucket', 'bucket', 'Balde'], ['pipette', 'pipette', 'Conta-gotas']]
    .map(([id, ic, label]) => `<button class="btn btn--sm ${state.tool === id ? 'btn--primary' : ''}" data-tool="${id}" aria-pressed="${state.tool === id}">${icon(ic)} ${label}</button>`).join('')}
          </div>
          <div class="row">
            <label class="check"><input type="color" data-color value="${esc(state.color)}"> Cor</label>
            <label class="check"><input type="checkbox" data-grid ${zoom >= 8 ? 'checked' : ''}> Grade</label>
          </div>
          <div class="palette" data-palette>${palette.map((c) => `<button style="background:${c}" data-c="${c}" title="${c}" aria-label="Cor ${c}" class="${c === state.color ? 'is-selected' : ''}"></button>`).join('')}</div>
          <div class="tool-row">
            <button class="btn btn--sm" data-undo>${icon('undo')} Desfazer</button>
            <button class="btn btn--sm" data-import>${icon('upload')} Importar PNG</button>
            <button class="btn btn--sm" data-restore>${icon('refresh')} Original</button>
            <input type="file" accept="image/png,image/*" class="hidden" data-file>
          </div>
          <div class="tool-row">
            <button class="btn btn--primary" data-save ${demo ? 'disabled' : ''}>${icon('save')} Salvar no pack</button>
          </div>
          <p class="hint" style="margin:0">Atalhos: Ctrl+Z desfaz. O pack precisa ser exportado de novo para levar a textura nova.</p>
        </div>
      </div>`;

    const canvas = editorEl.querySelector('[data-canvas]');
    const ctx = canvas.getContext('2d');
    const off = document.createElement('canvas');
    off.width = img.width;
    off.height = img.height;
    const gridBox = editorEl.querySelector('[data-grid]');
    const colorInput = editorEl.querySelector('[data-color]');

    const redraw = () => {
      off.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(state.img.data), img.width, img.height), 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
      if (gridBox.checked) {
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x <= img.width; x += 1) { ctx.moveTo(x * zoom + 0.5, 0); ctx.lineTo(x * zoom + 0.5, canvas.height); }
        for (let y = 0; y <= img.height; y += 1) { ctx.moveTo(0, y * zoom + 0.5); ctx.lineTo(canvas.width, y * zoom + 0.5); }
        ctx.stroke();
      }
    };
    let raf = 0;
    const changed = () => {
      state.dirty = true;
      redraw();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => v()?.updateTexture(state.img));
    };
    redraw();

    const setColor = (c) => {
      state.color = c;
      colorInput.value = c;
      editorEl.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('is-selected', b.dataset.c === c));
    };
    const pushUndo = () => {
      state.undo.push(new Uint8ClampedArray(state.img.data));
      if (state.undo.length > 60) state.undo.shift();
    };
    const paint = (x, y) => {
      if (state.tool === 'eraser') state.img.set(x, y, [0, 0, 0, 0]);
      else state.img.set(x, y, hexToRgb(state.color), 255);
    };
    const fill = (x, y) => {
      const target = state.img.get(x, y).join(',');
      const rgb = hexToRgb(state.color);
      if (target === [...rgb, 255].join(',')) return;
      const stack = [[x, y]];
      const seen = new Uint8Array(img.width * img.height);
      while (stack.length) {
        const [cx, cy] = stack.pop();
        if (cx < 0 || cy < 0 || cx >= img.width || cy >= img.height) continue;
        const k = cy * img.width + cx;
        if (seen[k] || state.img.get(cx, cy).join(',') !== target) continue;
        seen[k] = 1;
        state.img.set(cx, cy, rgb, 255);
        stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
      }
    };
    const cell = (ev) => {
      const r = canvas.getBoundingClientRect();
      return [Math.floor(((ev.clientX - r.left) / r.width) * img.width), Math.floor(((ev.clientY - r.top) / r.height) * img.height)];
    };
    let drawing = false;
    let last = null;
    const line = (a, b) => {
      let [x0, y0] = a;
      const [x1, y1] = b;
      const dx = Math.abs(x1 - x0); const sx = x0 < x1 ? 1 : -1;
      const dy = -Math.abs(y1 - y0); const sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        paint(x0, y0);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    };
    canvas.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      const [x, y] = cell(ev);
      if (state.tool === 'pipette') {
        const px = state.img.get(x, y);
        if (px[3] > 0) setColor(rgbToHex(px));
        state.tool = 'pencil';
        editorEl.querySelectorAll('[data-tool]').forEach((b) => { const on = b.dataset.tool === 'pencil'; b.classList.toggle('btn--primary', on); b.setAttribute('aria-pressed', String(on)); });
        return;
      }
      pushUndo();
      if (state.tool === 'bucket') { fill(x, y); changed(); return; }
      drawing = true;
      last = [x, y];
      canvas.setPointerCapture(ev.pointerId);
      paint(x, y);
      changed();
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!drawing) return;
      const p = cell(ev);
      if (last && p[0] === last[0] && p[1] === last[1]) return;
      line(last, p);
      last = p;
      changed();
    });
    const stop = () => { drawing = false; last = null; };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);

    editorEl.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => {
      state.tool = b.dataset.tool;
      editorEl.querySelectorAll('[data-tool]').forEach((x) => { const on = x === b; x.classList.toggle('btn--primary', on); x.setAttribute('aria-pressed', String(on)); });
    }));
    editorEl.querySelector('[data-palette]').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-c]');
      if (b) setColor(b.dataset.c);
    });
    colorInput.addEventListener('input', () => setColor(colorInput.value));
    gridBox.addEventListener('change', redraw);
    const undo = () => {
      const prev = state.undo.pop();
      if (!prev) return;
      state.img.data.set(prev);
      changed();
    };
    editorEl.querySelector('[data-undo]').addEventListener('click', undo);
    state.onKey = (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) {
        ev.preventDefault();
        undo();
      }
    };
    editorEl.querySelector('[data-restore]').addEventListener('click', () => {
      pushUndo();
      const orig = e.original();
      state.img.data.set(orig.data);
      changed();
      toast('Textura original restaurada. Clique em "Salvar no pack" para confirmar.');
    });
    const file = editorEl.querySelector('[data-file]');
    editorEl.querySelector('[data-import]').addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files[0];
      file.value = '';
      if (!f) return;
      try {
        const decoded = await decodeImageFile(f, 512);
        pushUndo();
        state.img.data.set(resample(decoded, img.width, img.height).data);
        changed();
        if (decoded.width !== img.width || decoded.height !== img.height) toast(`Imagem ajustada para ${img.width}×${img.height}.`, 'warn');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    editorEl.querySelector('[data-save]').addEventListener('click', async () => {
      const pack = state.pack;
      const fresh = await getPack(pack.id);
      if (!fresh) { toast('Pack não encontrado.', 'error'); return; }
      fresh.textures = { ...(fresh.textures || {}) };
      const orig = e.original();
      const same = orig.data.every((val, i) => val === state.img.data[i]);
      if (same) delete fresh.textures[e.key];
      else fresh.textures[e.key] = state.img.serialize();
      state.pack = await savePack(fresh);
      state.dirty = false;
      e.texture = state.img.clone();
      e.edited = !same;
      drawList();
      toast(same ? 'Textura original mantida no pack.' : 'Textura salva no pack. Exporte de novo para levar a mudança.');
    });
  }

  const keyHandler = (ev) => state.onKey?.(ev);
  document.addEventListener('keydown', keyHandler);
  const beforeUnload = (ev) => { if (state.dirty) { ev.preventDefault(); ev.returnValue = ''; } };
  window.addEventListener('beforeunload', beforeUnload);

  sel.addEventListener('change', () => loadPack(sel.value));
  const initial = params.id && packs.some((p) => p.id === params.id) ? params.id : (packs[0]?.id || DEMO_ID);
  await loadPack(initial);

  return () => {
    state.alive = false;
    document.removeEventListener('keydown', keyHandler);
    window.removeEventListener('beforeunload', beforeUnload);
    state.viewer?.dispose();
  };
}

