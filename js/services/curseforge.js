/**
 * Cliente da API do CurseForge (precisa de chave: https://console.curseforge.com/).
 * Usado quando o usuário coloca a chave nas Configurações:
 *  - Java: busca mods (gameId 432) filtrando versão e loader.
 *  - Bedrock: busca addons (gameId 78022 — o Modrinth não hospeda conteúdo Bedrock).
 *
 * A API do CurseForge nem sempre aceita chamadas diretas do navegador (CORS). Por isso
 * existe o campo "Proxy" nas Configurações: o site troca https://api.curseforge.com por ele.
 */
import { fetchJson } from './http.js';
import { getSettings, cacheGet, cacheSet } from '../state/storage.js';

export const CF_GAME_JAVA = 432;
export const CF_GAME_BEDROCK = 78022;
const CF_CLASS_JAVA = { mod: 6, resourcepack: 12, shader: 6552, modpack: 4471, datapack: 6945 };
const LOADER_TYPE = { forge: 1, fabric: 4, quilt: 5, neoforge: 6 };

export function hasCurseForge() {
  return Boolean(getSettings().curseforgeKey);
}

function base() {
  const proxy = getSettings().curseforgeProxy.trim().replace(/\/+$/, '');
  return proxy || 'https://api.curseforge.com';
}

async function cf(path, { method = 'GET', body } = {}) {
  const key = getSettings().curseforgeKey.trim();
  if (!key) throw new Error('Configure a chave da API do CurseForge nas Configurações.');
  try {
    return await fetchJson(`${base()}${path}`, {
      method,
      body: body ? JSON.stringify(body) : undefined,
      headers: { 'x-api-key': key, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      retries: 1,
    });
  } catch (err) {
    if (err.status === 403 || err.status === 401) throw new Error('A chave do CurseForge foi recusada. Confira nas Configurações.');
    if (err.status === 0) throw new Error('Não foi possível acessar a API do CurseForge pelo navegador. Configure um proxy nas Configurações (veja a Ajuda).');
    throw err;
  }
}

export function normalizeMod(m, edition = 'java') {
  const allow = m.allowModDistribution !== false; // null = permitido (padrão antigo)
  return {
    source: 'curseforge',
    id: String(m.id),
    cfId: m.id,
    slug: m.slug,
    title: m.name,
    description: m.summary || '',
    icon: m.logo?.thumbnailUrl || m.logo?.url || '',
    downloads: m.downloadCount || 0,
    author: m.authors?.[0]?.name || '',
    projectType: edition === 'bedrock' ? 'addon' : 'mod',
    url: m.links?.websiteUrl || `https://www.curseforge.com/minecraft/mc-mods/${m.slug}`,
    license: { id: allow ? 'CF-allow' : 'CF-deny', label: allow ? 'Distribuição permitida pelo autor' : 'Distribuição proibida pelo autor', redistributable: allow },
    clientSide: 'required',
    serverSide: 'required',
    categories: (m.categories || []).map((c) => c.name),
  };
}

/** Classe "Addons" do Minecraft Bedrock (descoberta pela API e guardada em cache). */
async function bedrockAddonClassId() {
  const cached = cacheGet('cf-bedrock-addon-class');
  if (cached) return cached;
  const data = await cf(`/v1/categories?gameId=${CF_GAME_BEDROCK}&classesOnly=true`);
  const cls = (data.data || []).find((c) => /add-?on/i.test(c.name)) || (data.data || [])[0];
  if (!cls) throw new Error('Não encontrei a categoria de addons do Bedrock no CurseForge.');
  cacheSet('cf-bedrock-addon-class', cls.id, 7 * 24 * 60 * 60 * 1000);
  return cls.id;
}

/**
 * Busca mods (Java) ou addons (Bedrock).
 * Observação: o CurseForge não marca a versão exata do Bedrock em todos os addons,
 * então para Bedrock o filtro de versão é feito pelo texto da versão quando existir.
 */
export async function searchCurseForge({ query = '', edition, version, loader, projectType = 'mod', limit = 20, offset = 0 }) {
  const params = new URLSearchParams({ searchFilter: query, sortField: '2', sortOrder: 'desc', pageSize: String(limit), index: String(offset) });
  if (edition === 'bedrock') {
    params.set('gameId', String(CF_GAME_BEDROCK));
    params.set('classId', String(await bedrockAddonClassId()));
  } else {
    params.set('gameId', String(CF_GAME_JAVA));
    params.set('classId', String(CF_CLASS_JAVA[projectType] || 6));
    if (version) params.set('gameVersion', version);
    if (loader && projectType === 'mod' && LOADER_TYPE[loader]) params.set('modLoaderType', String(LOADER_TYPE[loader]));
  }
  const data = await cf(`/v1/mods/search?${params}`);
  return { hits: (data.data || []).map((m) => normalizeMod(m, edition)), total: data.pagination?.totalCount || 0 };
}

/**
 * Arquivo mais recente compatível. Para Bedrock aceita qualquer arquivo .mcaddon/.mcpack.
 * @returns {Promise<null|{id, fileId, versionNumber, file:{url, filename, size, sha1}, dependencies:[]}>}
 */
export async function getCompatibleFile(modId, { edition, version, loader }) {
  const params = new URLSearchParams({ pageSize: '30' });
  if (edition !== 'bedrock') {
    if (version) params.set('gameVersion', version);
    if (loader && LOADER_TYPE[loader]) params.set('modLoaderType', String(LOADER_TYPE[loader]));
  }
  const data = await cf(`/v1/mods/${modId}/files?${params}`);
  let files = data.data || [];
  if (edition === 'bedrock') {
    files = files.filter((f) => /\.(mcaddon|mcpack|zip)$/i.test(f.fileName));
    const exact = files.filter((f) => (f.gameVersions || []).some((g) => version && String(version).startsWith(String(g).replace(/\.x$/, ''))));
    if (exact.length) files = exact;
  }
  if (!files.length) return null;
  const best = files.find((f) => f.releaseType === 1) || files[0];
  const sha1 = (best.hashes || []).find((h) => h.algo === 1)?.value || '';
  return {
    id: String(best.id),
    fileId: best.id,
    versionNumber: best.displayName,
    file: { url: best.downloadUrl || '', filename: best.fileName, size: best.fileLength || 0, sha1, sha512: '' },
    dependencies: (best.dependencies || []).map((d) => ({
      projectId: String(d.modId),
      type: d.relationType === 3 ? 'required' : d.relationType === 5 ? 'incompatible' : d.relationType === 2 ? 'optional' : 'embedded',
    })),
  };
}

export async function getCurseForgeMods(ids, edition = 'java') {
  if (!ids.length) return [];
  const data = await cf('/v1/mods', { method: 'POST', body: { modIds: ids.map(Number) } });
  return (data.data || []).map((m) => normalizeMod(m, edition));
}
