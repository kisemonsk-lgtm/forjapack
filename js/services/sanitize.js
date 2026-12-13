/**
 * Limpa e valida o conteúdo criado do zero (vindo da IA, dos temas ou da edição do usuário).
 * Garante IDs válidos, números dentro de limites e receitas que fazem sentido
 * para a edição/versão escolhidas.
 */
import { isValidVanillaIngredient } from '../data/vanilla.js';
import { ABILITIES, ITEM_STYLES, BLOCK_STYLES, MOB_MODELS } from '../data/themes.js';

const ITEM_KINDS = ['material', 'food', 'weapon', 'tool', 'magic', 'armor'];
const BEHAVIORS = ['hostile', 'neutral', 'passive'];
const SIZES = ['small', 'medium', 'large'];
const SPAWNS = ['overworld', 'nether', 'end', 'caves', 'none'];
const PALETTE = ['#10b981', '#e74c3c', '#3498db', '#9b59b6', '#f1c40f', '#e67e22', '#1abc9c', '#95a5a6'];

/** Transforma qualquer texto num identificador válido: minúsculas, a-z, 0-9 e _. */
export function slugId(text, fallback = 'item') {
  let s = String(text || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  if (!s) s = fallback;
  if (/^[0-9]/.test(s)) s = `x_${s}`;
  return s;
}

/** Namespace do pack (ex.: "fp_reino_dos_drag"). */
export function makeNamespace(name) {
  return `fp_${slugId(name, 'pack').slice(0, 13)}`.replace(/_+$/, '');
}

const clampNum = (v, min, max, def) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
};
const hex = (v, def) => (/^#[0-9a-f]{6}$/i.test(String(v || '').trim()) ? String(v).trim().toLowerCase() : def);
const str = (v, max, def = '') => {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  return (s || def).slice(0, max);
};
const pick = (v, list, def) => (list.includes(v) ? v : def);

function defaultStyle(kind) {
  return { material: 'ingot', food: 'bread', weapon: 'sword', tool: 'pickaxe', magic: 'staff', armor: 'ingot' }[kind] || 'ingot';
}

/**
 * @param {object} custom conteúdo bruto
 * @param {{edition:'java'|'bedrock', version:string, lightweight?:boolean}} ctx
 * @returns {{custom:object, warnings:string[]}}
 */
export function sanitizeCustom(custom = {}, ctx) {
  const warnings = [];
  const used = new Set();
  const uniqueId = (raw, fallback) => {
    let id = slugId(raw, fallback);
    let n = 2;
    const base = id;
    while (used.has(id)) id = `${base}_${n++}`;
    used.add(id);
    return id;
  };
  const limits = ctx.lightweight
    ? { items: 16, blocks: 8, mobs: 3, recipes: 30 }
    : { items: 24, blocks: 12, mobs: 8, recipes: 48 };

  const items = (Array.isArray(custom.items) ? custom.items : []).slice(0, limits.items).map((it, i) => {
    const kind = pick(it.kind, ITEM_KINDS, 'material');
    const out = {
      id: uniqueId(it.id || it.name, `item_${i + 1}`),
      name: str(it.name, 48, `Item ${i + 1}`),
      kind,
      style: pick(it.style, ITEM_STYLES, defaultStyle(kind)),
      color: hex(it.color, PALETTE[i % PALETTE.length]),
      secondary_color: hex(it.secondary_color, '#3d4750'),
      description: str(it.description, 160),
      nutrition: kind === 'food' ? Math.round(clampNum(it.nutrition, 1, 20, 6)) : 0,
      damage: kind === 'weapon' || kind === 'tool' ? Math.round(clampNum(it.damage, 1, 30, 6)) : 0,
      durability: kind === 'weapon' || kind === 'tool' || kind === 'armor' ? Math.round(clampNum(it.durability, 10, 5000, 800)) : 0,
      ability: kind === 'magic' ? pick(it.ability, Object.keys(ABILITIES), 'cura') : 'none',
      glint: Boolean(it.glint),
      removed: Boolean(it.removed),
    };
    if (out.ability === 'none' && kind === 'magic') out.ability = 'cura';
    return out;
  });

  const blocks = (Array.isArray(custom.blocks) ? custom.blocks : []).slice(0, limits.blocks).map((b, i) => ({
    id: uniqueId(b.id || b.name, `block_${i + 1}`),
    name: str(b.name, 48, `Bloco ${i + 1}`),
    style: pick(b.style, BLOCK_STYLES, 'stone'),
    color: hex(b.color, PALETTE[(i + 3) % PALETTE.length]),
    secondary_color: hex(b.secondary_color, '#5b6873'),
    hardness: clampNum(b.hardness, 0.2, 50, 2),
    light: Math.round(clampNum(b.light, 0, 15, 0)),
    drops_item: String(b.drops_item || ''),
    removed: Boolean(b.removed),
  }));

  const mobs = (Array.isArray(custom.mobs) ? custom.mobs : []).slice(0, limits.mobs).map((m, i) => {
    const behavior = pick(m.behavior, BEHAVIORS, 'passive');
    return {
      id: uniqueId(m.id || m.name, `mob_${i + 1}`),
      name: str(m.name, 48, `Criatura ${i + 1}`),
      model: pick(m.model, MOB_MODELS, 'quadruped'),
      behavior,
      health: Math.round(clampNum(m.health, 1, 500, 20)),
      damage: behavior === 'passive' ? 0 : Math.round(clampNum(m.damage, 1, 50, 4)),
      speed: Math.round(clampNum(m.speed, 0.1, 0.6, 0.25) * 100) / 100,
      color: hex(m.color, PALETTE[(i + 5) % PALETTE.length]),
      secondary_color: hex(m.secondary_color, '#2c3e50'),
      flying: Boolean(m.flying),
      size: pick(m.size, SIZES, 'medium'),
      spawn: pick(m.spawn, SPAWNS, 'overworld'),
      drops: Array.isArray(m.drops) ? m.drops : [],
      java_base: typeof m.java_base === 'string' ? m.java_base : '',
      removed: Boolean(m.removed),
    };
  });

  // Mapa de IDs: aceita referências pelo id original ou pelo id já limpo.
  const itemIds = new Set(items.map((x) => x.id));
  const blockIds = new Set(blocks.map((x) => x.id));
  const customIds = new Set([...itemIds, ...blockIds]);
  const resolveRef = (ref) => {
    const r = String(ref || '').trim();
    if (!r) return null;
    if (r.startsWith('#') || r.startsWith('minecraft:')) {
      return isValidVanillaIngredient(r, ctx.edition, ctx.version) ? (r.startsWith('#') ? r : r) : null;
    }
    const id = slugId(r.replace(/^[a-z0-9_]+:/, ''));
    if (customIds.has(id)) return id;
    // A IA às vezes manda itens vanilla sem o prefixo "minecraft:".
    if (isValidVanillaIngredient(`minecraft:${id}`, ctx.edition, ctx.version)) return `minecraft:${id}`;
    return null;
  };

  blocks.forEach((b) => {
    if (b.drops_item) {
      const ref = resolveRef(b.drops_item);
      b.drops_item = ref && !ref.startsWith('#') ? ref : '';
    }
  });
  mobs.forEach((m) => {
    m.drops = m.drops
      .map((d) => ({ item: resolveRef(d.item), min: Math.round(clampNum(d.min, 0, 16, 0)), max: Math.round(clampNum(d.max, 1, 16, 1)) }))
      .filter((d) => d.item && !d.item.startsWith('#'))
      .map((d) => ({ ...d, max: Math.max(d.min, d.max) }))
      .slice(0, 4);
  });

  const recipes = [];
  (Array.isArray(custom.recipes) ? custom.recipes : []).forEach((r, i) => {
    if (recipes.length >= limits.recipes) return;
    const type = pick(r.type, ['shaped', 'shapeless', 'smelting'], 'shapeless');
    const result = resolveRef(r.result);
    if (!result || result.startsWith('#')) {
      warnings.push(`Receita ${i + 1} ignorada: o resultado "${r.result}" não existe.`);
      return;
    }
    const out = { result, count: Math.round(clampNum(r.count, 1, 64, 1)), type, bedrockOnly: Boolean(r.bedrockOnly), removed: Boolean(r.removed) };
    let ingredientRefs = [];
    if (type === 'shaped') {
      let pattern = (Array.isArray(r.pattern) ? r.pattern : []).map((row) => String(row).slice(0, 3)).filter((row) => row.length).slice(0, 3);
      const keyList = Array.isArray(r.key) ? r.key : Object.entries(r.key || {}).map(([symbol, item]) => ({ symbol, item }));
      const key = {};
      keyList.forEach((k) => {
        const sym = String(k.symbol || '').slice(0, 1);
        const ref = resolveRef(k.item);
        if (sym && sym !== ' ' && ref) key[sym] = ref;
      });
      if (!pattern.length) { warnings.push(`Receita de "${result}" ignorada: padrão vazio.`); return; }
      const width = Math.max(...pattern.map((p) => p.length));
      pattern = pattern.map((p) => p.padEnd(width, ' '));
      const symbols = new Set(pattern.join('').replace(/ /g, '').split(''));
      const missing = [...symbols].filter((s) => !key[s]);
      if (missing.length || !symbols.size) {
        warnings.push(`Receita de "${result}" ignorada: ingrediente inválido ou inexistente nesta versão (${missing.join(', ') || 'vazio'}).`);
        return;
      }
      Object.keys(key).forEach((s) => { if (!symbols.has(s)) delete key[s]; });
      out.pattern = pattern;
      out.key = key;
      ingredientRefs = Object.values(key);
    } else if (type === 'shapeless') {
      const ings = (Array.isArray(r.ingredients) ? r.ingredients : []).slice(0, 9).map(resolveRef);
      if (!ings.length || ings.some((x) => !x)) {
        warnings.push(`Receita de "${result}" ignorada: ingrediente inválido ou inexistente nesta versão.`);
        return;
      }
      out.ingredients = ings;
      ingredientRefs = ings;
    } else {
      const input = resolveRef(r.input);
      if (!input || input.startsWith('#')) {
        warnings.push(`Receita de fornalha de "${result}" ignorada: ingrediente inválido.`);
        return;
      }
      out.input = input;
      ingredientRefs = [input];
    }
    // Java: receitas não reconhecem itens personalizados (feitos com componentes) como ingrediente.
    const usesCustom = ingredientRefs.some((x) => !x.startsWith('minecraft:') && !x.startsWith('#'));
    if (usesCustom) out.bedrockOnly = true;
    recipes.push(out);
  });

  const starterKit = (Array.isArray(custom.starter_kit) ? custom.starter_kit : [])
    .map((x) => resolveRef(x)).filter((x) => x && itemIds.has(x)).slice(0, 6);

  return {
    custom: {
      items, blocks, mobs, recipes,
      welcome_message: str(custom.welcome_message, 200),
      starter_kit: starterKit,
    },
    warnings,
  };
}
