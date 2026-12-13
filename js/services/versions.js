/**
 * Versões do jogo, loaders disponíveis por versão e pack_format.
 *
 * Java:
 *   - Lista de versões: API do Modrinth (/v2/tag/game_version) → manifesto oficial da Mojang → tabela embutida.
 *   - Fabric: meta.fabricmc.net (oficial, com CORS).
 *   - Forge e NeoForge: launcher-meta.modrinth.com (espelho usado pelo Modrinth App, com CORS;
 *     o site oficial do Forge não permite acesso direto do navegador).
 *   - pack_format: tabela embutida → resumo do misode/mcmeta no GitHub para versões novas.
 * Bedrock: lista mantida no próprio site (js/data/bedrock-data.js).
 */
import { fetchJson } from './http.js';
import { cacheGet, cacheSet } from '../state/storage.js';
import {
  PACK_FORMATS, JAVA_RELEASES_FALLBACK, FABRIC_GAME_FALLBACK, FABRIC_LOADER_FALLBACK,
  FORGE_FALLBACK, NEOFORGE_FALLBACK,
} from '../data/java-data.js';
import { BEDROCK_VERSIONS, compareVersions } from '../data/bedrock-data.js';

const HOUR = 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* Java — lista de versões                                             */
/* ------------------------------------------------------------------ */

/**
 * @returns {Promise<{versions: {id:string,type:'release'|'snapshot',date?:string}[], source:string}>}
 */
export async function getJavaVersions() {
  const cached = cacheGet('java-versions');
  if (cached) return cached;
  let result;
  try {
    const tags = await fetchJson('https://api.modrinth.com/v2/tag/game_version', { timeout: 12000, retries: 1 });
    result = {
      versions: tags.map((t) => ({ id: t.version, type: t.version_type === 'release' ? 'release' : 'snapshot', date: t.date })),
      source: 'Modrinth',
    };
  } catch {
    try {
      const man = await fetchJson('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json', { timeout: 12000, retries: 1 });
      result = {
        versions: man.versions.map((v) => ({ id: v.id, type: v.type === 'release' ? 'release' : 'snapshot', date: v.releaseTime })),
        source: 'Mojang',
      };
    } catch {
      return {
        versions: JAVA_RELEASES_FALLBACK.map((id) => ({ id, type: 'release' })),
        source: 'tabela interna (sem conexão)',
      };
    }
  }
  result.versions.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  cacheSet('java-versions', result, 6 * HOUR);
  return result;
}

/** Versão parece uma versão Java válida? (1.20.1, 26.4, 24w14a, 1.21-pre1 …) */
export function looksLikeJavaVersion(text) {
  return /^(\d+\.\d+(\.\d+)?([-_ ](pre|rc|snapshot)[-_ ]?\d+)?|\d{2}w\d{2}[a-z])$/i.test(String(text || '').trim());
}

/* ------------------------------------------------------------------ */
/* Java — loaders por versão                                           */
/* ------------------------------------------------------------------ */

function pickLoaderVersion(loaders) {
  const stableish = loaders.filter((l) => !/beta|alpha|rc/i.test(l.id));
  return (stableish[0] || loaders[0])?.id || null;
}

async function getForgeLikeMap(kind) {
  const key = `${kind}-map`;
  const cached = cacheGet(key);
  if (cached) return cached;
  const url = kind === 'forge'
    ? 'https://launcher-meta.modrinth.com/forge/v0/manifest.json'
    : 'https://launcher-meta.modrinth.com/neo/v0/manifest.json';
  const data = await fetchJson(url, { timeout: 20000, retries: 1 });
  const map = {};
  for (const gv of data.gameVersions || []) {
    if (gv.loaders?.length) map[gv.id] = pickLoaderVersion(gv.loaders);
  }
  cacheSet(key, map, 12 * HOUR);
  return map;
}

async function getFabricInfo() {
  const cached = cacheGet('fabric-info');
  if (cached) return cached;
  const [games, loaders] = await Promise.all([
    fetchJson('https://meta.fabricmc.net/v2/versions/game', { timeout: 12000, retries: 1 }),
    fetchJson('https://meta.fabricmc.net/v2/versions/loader', { timeout: 12000, retries: 1 }),
  ]);
  const info = {
    games: games.map((g) => g.version),
    loader: (loaders.find((l) => l.stable) || loaders[0])?.version || FABRIC_LOADER_FALLBACK,
  };
  cacheSet('fabric-info', info, 12 * HOUR);
  return info;
}

/**
 * Quais loaders existem para a versão do Minecraft Java escolhida.
 * @returns {Promise<{forge:{available:boolean,version:string|null}, neoforge:{...}, fabric:{...}, approximate:boolean}>}
 */
export async function getJavaLoaders(mcVersion) {
  let approximate = false;
  const [forgeMap, neoMap, fabric] = await Promise.all([
    getForgeLikeMap('forge').catch(() => { approximate = true; return FORGE_FALLBACK; }),
    getForgeLikeMap('neo').catch(() => { approximate = true; return NEOFORGE_FALLBACK; }),
    getFabricInfo().catch(() => { approximate = true; return { games: FABRIC_GAME_FALLBACK, loader: FABRIC_LOADER_FALLBACK }; }),
  ]);
  return {
    forge: { available: Boolean(forgeMap[mcVersion]), version: forgeMap[mcVersion] || null },
    neoforge: { available: Boolean(neoMap[mcVersion]), version: neoMap[mcVersion] || null },
    fabric: { available: fabric.games.includes(mcVersion), version: fabric.games.includes(mcVersion) ? fabric.loader : null },
    approximate,
  };
}

/* ------------------------------------------------------------------ */
/* Java — pack_format                                                   */
/* ------------------------------------------------------------------ */

function rowToFormat(row, source) {
  return { data: [row[1], row[2]], resource: [row[3], row[4]], source };
}

/**
 * pack_format do datapack e do resource pack para uma versão Java.
 * @returns {Promise<{data:[number,number], resource:[number,number], source:string}>}
 */
export async function getPackFormat(mcVersion) {
  const row = PACK_FORMATS.find((r) => r[0] === mcVersion);
  if (row) return rowToFormat(row, 'tabela');
  // Versão nova (ou snapshot): busca o resumo atualizado.
  try {
    let summary = cacheGet('mcmeta-summary');
    if (!summary) {
      const all = await fetchJson('https://raw.githubusercontent.com/misode/mcmeta/summary/versions/data.json', { timeout: 15000, retries: 1 });
      summary = all.map((v) => [v.id, v.data_pack_version, v.data_pack_version_minor || 0, v.resource_pack_version, v.resource_pack_version_minor || 0]);
      cacheSet('mcmeta-summary', summary, 24 * HOUR);
    }
    const found = summary.find((r) => r[0] === mcVersion);
    if (found) return rowToFormat(found, 'mcmeta');
  } catch { /* segue para a aproximação */ }
  return approximatePackFormat(mcVersion);
}

/** Usa a versão conhecida mais próxima abaixo (ou a mais nova, se for maior que todas). */
export function approximatePackFormat(mcVersion) {
  if (/^1\.13/.test(mcVersion)) return { data: [4, 0], resource: [4, 0], source: 'aproximado' };
  if (/^1\.(1[0-2]|[0-9])(\.|$)/.test(mcVersion)) return { data: [3, 0], resource: [3, 0], source: 'aproximado' };
  const numeric = /^\d+\.\d+(\.\d+)?$/.test(mcVersion);
  if (numeric) {
    const lower = PACK_FORMATS.find((r) => compareVersions(r[0], mcVersion) <= 0);
    if (lower) return rowToFormat(lower, 'aproximado');
  }
  return rowToFormat(PACK_FORMATS[0], 'aproximado');
}

/* ------------------------------------------------------------------ */
/* Bedrock                                                             */
/* ------------------------------------------------------------------ */

export function getBedrockVersions() {
  return BEDROCK_VERSIONS;
}
