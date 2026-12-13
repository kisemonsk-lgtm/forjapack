/**
 * Orquestra a geração do conteúdo do pack a partir do plano aprovado.
 *
 * Saída: "pacotes" (bundles) de arquivos — no Bedrock, behavior pack e resource pack;
 * no Java, datapack, resource pack e (se houver blocos) o esqueleto de mod.
 * Edições feitas pelo usuário no editor de arquivos substituem os arquivos gerados,
 * e tudo passa pela validação antes de exportar.
 */
import { BEDROCK_VERSIONS, parseBedrockVersion } from '../data/bedrock-data.js';
import { getPackFormat } from '../services/versions.js';
import { makeNamespace } from '../services/sanitize.js';
import { buildAssets } from './assets.js';
import { generateBedrock } from './bedrock.js';
import { generateJava } from './java.js';
import { generateModSkeleton } from './java-mod.js';
import { validateFiles, isUuid } from './validate.js';

function newUuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * Conteúdo efetivo: tira o que o usuário removeu e tudo que dependia disso
 * (receitas com o item removido, drops, kit inicial), para nenhum arquivo
 * apontar para um item que não existe.
 */
export function effectiveCustom(custom = {}) {
  const items = (custom.items || []).filter((x) => !x.removed);
  const blocks = (custom.blocks || []).filter((x) => !x.removed);
  const mobs = (custom.mobs || []).filter((x) => !x.removed);
  const alive = new Set([...items, ...blocks].map((x) => x.id));
  const ok = (ref) => !ref || String(ref).startsWith('#') || String(ref).startsWith('minecraft:') || alive.has(ref);
  const recipes = (custom.recipes || []).filter((r) => {
    if (r.removed || !ok(r.result)) return false;
    const refs = r.type === 'shaped' ? Object.values(r.key || {}) : r.type === 'shapeless' ? (r.ingredients || []) : [r.input];
    return refs.every(ok);
  });
  return {
    ...custom,
    items,
    blocks: blocks.map((b) => (ok(b.drops_item) ? b : { ...b, drops_item: '' })),
    mobs: mobs.map((m) => ({ ...m, drops: (m.drops || []).filter((d) => ok(d.item)) })),
    recipes,
    starter_kit: (custom.starter_kit || []).filter((id) => alive.has(id)),
  };
}

/** UUIDs do manifest: novos para cada pack, mas fixos depois (para atualizar no jogo). */
export function ensureUuids(pack) {
  const keys = ['bpHeader', 'bpData', 'bpScript', 'rpHeader', 'rpRes'];
  const u = { ...(pack.uuids || {}) };
  const seen = new Set();
  keys.forEach((k) => {
    if (!isUuid(u[k]) || seen.has(u[k])) u[k] = newUuid();
    seen.add(u[k]);
  });
  pack.uuids = u;
  return u;
}

export function bedrockVersionOf(pack) {
  return parseBedrockVersion(pack.version) || BEDROCK_VERSIONS[0];
}

/**
 * @param {object} pack pack salvo (com plan aprovado)
 * @returns {Promise<{bundles:Array, issues:Array, warnings:string[], assets:object, ns:string, commands:string[], packFormat?:object, version:any}>}
 */
export async function buildPack(pack) {
  const plan = pack.plan;
  if (!plan) throw new Error('Este pack ainda não tem um plano.');
  const ns = plan.namespace || makeNamespace(pack.name);
  const custom = effectiveCustom(plan.custom || {});
  const assets = buildAssets(custom, pack.textures || {}, pack.edition);
  const warnings = [];
  const bundles = [];
  let commands = [];
  let packFormat;
  let version = pack.version;
  const safeName = String(pack.name || 'Pack').replace(/[\\/:*?"<>|]+/g, '').trim() || 'Pack';

  if (pack.edition === 'bedrock') {
    version = bedrockVersionOf(pack);
    const uuids = ensureUuids(pack);
    const r = generateBedrock({ pack, custom, assets, version, ns, uuids, build: pack.build || 1 });
    warnings.push(...r.warnings);
    bundles.push({ id: 'bp', kind: 'bedrock-bp', label: 'Behavior pack', folder: `${safeName} BP`, files: r.bp });
    bundles.push({ id: 'rp', kind: 'bedrock-rp', label: 'Resource pack', folder: `${safeName} RP`, files: r.rp });
  } else {
    packFormat = await getPackFormat(pack.version);
    const r = generateJava({ pack, custom, assets, version: pack.version, ns, packFormat });
    warnings.push(...r.warnings);
    commands = r.commands;
    if (r.enabled && Object.keys(r.datapack).length) bundles.push({ id: 'datapack', kind: 'datapack', label: 'Datapack', folder: `${ns}_datapack`, files: r.datapack });
    if (Object.keys(r.resourcepack).length) bundles.push({ id: 'resourcepack', kind: 'resourcepack', label: 'Resource pack', folder: `${ns}_resourcepack`, files: r.resourcepack });
    const mod = generateModSkeleton({ pack, custom, assets, version: pack.version, loader: pack.loader, ns, packFormat });
    if (mod) bundles.push({ id: 'mod', kind: 'mod', label: 'Esqueleto de mod', folder: `${ns}_mod`, files: mod.files, meta: mod });
    if (packFormat.source === 'aproximado') warnings.push(`O pack_format da versão ${pack.version} foi estimado pela versão conhecida mais próxima.`);
  }

  // Edições manuais do usuário (editor de arquivos).
  const overrides = pack.overrides || {};
  bundles.forEach((b) => {
    b.edited = [];
    Object.entries(overrides).forEach(([key, text]) => {
      const [bid, ...rest] = key.split('/');
      const path = rest.join('/');
      if (bid !== b.id || typeof text !== 'string') return;
      b.files[path] = text;
      b.edited.push(path);
    });
  });

  const issues = bundles.flatMap((b) => validateFiles(b.files, { kind: b.kind, label: b.label }).map((i) => ({ ...i, bundle: b.id })));
  return { bundles, issues, warnings, assets, ns, commands, packFormat, version };
}

/** Lista resumida dos arquivos de um pacote (para o explorador). */
export function fileTree(bundle) {
  return Object.keys(bundle.files).sort((a, b) => {
    const da = a.split('/').length; const db = b.split('/').length;
    if (da === 1 && db > 1) return -1;
    if (db === 1 && da > 1) return 1;
    return a.localeCompare(b);
  });
}
