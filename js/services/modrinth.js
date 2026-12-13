/**
 * Cliente da API do Modrinth (gratuita, sem chave): https://docs.modrinth.com/api/
 * Usado para buscar mods, resource packs, shaders e datapacks do Minecraft Java,
 * filtrando por versão e loader.
 */
import { fetchJson } from './http.js';
import { cacheGet, cacheSet } from '../state/storage.js';
import { checkLicense } from '../data/licenses.js';

const API = 'https://api.modrinth.com/v2';

/** Loaders aceitos por tipo de projeto, conforme o loader do pack. */
export function loadersFor(projectType, loader, mcVersion) {
  if (projectType === 'resourcepack') return ['minecraft'];
  if (projectType === 'shader') return loader === 'forge' ? ['optifine', 'iris'] : ['iris', 'optifine'];
  if (projectType === 'datapack') return ['datapack'];
  // NeoForge 1.20.1 ainda carrega mods feitos para Forge.
  if (loader === 'neoforge' && mcVersion === '1.20.1') return ['neoforge', 'forge'];
  return [loader];
}

/** Normaliza um projeto (da busca ou do /project) para o formato interno do ForjaPack. */
export function normalizeProject(p) {
  const type = p.project_type || 'mod';
  const licenseId = typeof p.license === 'string' ? p.license : p.license?.id;
  const lic = checkLicense(licenseId);
  return {
    source: 'modrinth',
    id: p.project_id || p.id,
    slug: p.slug,
    title: p.title,
    description: p.description || '',
    icon: p.icon_url || '',
    downloads: p.downloads || 0,
    author: p.author || '',
    projectType: type,
    url: `https://modrinth.com/${type}/${p.slug}`,
    license: { id: licenseId || '', label: lic.label, redistributable: lic.redistributable },
    clientSide: p.client_side || 'required',
    serverSide: p.server_side || 'required',
    categories: p.display_categories || p.categories || [],
  };
}

/**
 * Busca projetos.
 * @param {{query?:string, version?:string, loader?:string, projectType?:string, categories?:string[],
 *          index?:'relevance'|'downloads'|'follows'|'newest'|'updated', limit?:number, offset?:number, signal?:AbortSignal}} o
 */
export async function searchProjects(o = {}) {
  const projectType = o.projectType || 'mod';
  const facets = [[`project_type:${projectType}`]];
  if (o.version) facets.push([`versions:${o.version}`]);
  if (o.loader && (projectType === 'mod' || projectType === 'modpack')) {
    facets.push(loadersFor(projectType, o.loader, o.version).map((l) => `categories:${l}`));
  }
  if (projectType === 'shader' && o.loader) facets.push(loadersFor('shader', o.loader).map((l) => `categories:${l}`));
  (o.categories || []).forEach((c) => facets.push([`categories:${c}`]));
  const params = new URLSearchParams({
    query: o.query || '',
    facets: JSON.stringify(facets),
    index: o.index || 'relevance',
    limit: String(o.limit || 20),
    offset: String(o.offset || 0),
  });
  const data = await fetchJson(`${API}/search?${params}`, { signal: o.signal });
  return { hits: (data.hits || []).map(normalizeProject), total: data.total_hits || 0 };
}

/** Busca vários projetos de uma vez por id ou slug. Projetos inexistentes são ignorados. */
export async function getProjects(idsOrSlugs) {
  const list = [...new Set(idsOrSlugs.filter(Boolean))];
  if (!list.length) return [];
  const out = [];
  for (let i = 0; i < list.length; i += 80) {
    const chunk = list.slice(i, i + 80);
    const data = await fetchJson(`${API}/projects?ids=${encodeURIComponent(JSON.stringify(chunk))}`);
    out.push(...data.map(normalizeProject));
  }
  return out;
}

export async function getProject(idOrSlug) {
  const p = await fetchJson(`${API}/project/${encodeURIComponent(idOrSlug)}`, { retries: 1 });
  return normalizeProject(p);
}

/**
 * Versão (arquivo) mais recente do projeto compatível com a versão do jogo e o loader.
 * Prefere versões "release"; aceita beta/alpha se não houver release.
 * @returns {Promise<null | {id, versionNumber, versionType, file:{url, filename, size, sha1, sha512}, dependencies:[]}>}
 */
export async function getCompatibleVersion(projectId, { version, loader, projectType = 'mod' }) {
  const loaders = loadersFor(projectType, loader, version);
  const params = new URLSearchParams({
    loaders: JSON.stringify(loaders),
    game_versions: JSON.stringify([version]),
  });
  const list = await fetchJson(`${API}/project/${encodeURIComponent(projectId)}/version?${params}`);
  if (!Array.isArray(list) || !list.length) return null;
  const best = list.find((v) => v.version_type === 'release') || list.find((v) => v.version_type === 'beta') || list[0];
  return normalizeVersion(best);
}

export function normalizeVersion(v) {
  const file = v.files.find((f) => f.primary) || v.files[0];
  return {
    id: v.id,
    projectId: v.project_id,
    versionNumber: v.version_number,
    versionType: v.version_type,
    loaders: v.loaders,
    file: file ? {
      url: file.url,
      filename: file.filename,
      size: file.size,
      sha1: file.hashes?.sha1 || '',
      sha512: file.hashes?.sha512 || '',
    } : null,
    dependencies: (v.dependencies || []).map((d) => ({
      projectId: d.project_id,
      versionId: d.version_id,
      type: d.dependency_type, // required | optional | incompatible | embedded
    })),
  };
}

/** Várias versões por id (para dependências que apontam uma versão exata). */
export async function getVersions(ids) {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return [];
  const data = await fetchJson(`${API}/versions?ids=${encodeURIComponent(JSON.stringify(list))}`);
  return data.map(normalizeVersion);
}

/** Categorias do Modrinth (para filtros da Biblioteca). */
export async function getCategories() {
  const cached = cacheGet('modrinth-categories');
  if (cached) return cached;
  const data = await fetchJson(`${API}/tag/category`);
  cacheSet('modrinth-categories', data, 24 * 60 * 60 * 1000);
  return data;
}

/** Tradução das categorias mais comuns do Modrinth. */
export const CATEGORY_PT = {
  adventure: 'Aventura', cursed: 'Bizarro', decoration: 'Decoração', economy: 'Economia', equipment: 'Equipamentos',
  food: 'Comida', 'game-mechanics': 'Mecânicas', library: 'Biblioteca', magic: 'Magia', management: 'Gerenciamento',
  minigame: 'Minijogos', mobs: 'Criaturas', optimization: 'Otimização', social: 'Social', storage: 'Armazenamento',
  technology: 'Tecnologia', transportation: 'Transporte', utility: 'Utilidades', worldgen: 'Geração de mundo',
  blocks: 'Blocos', entities: 'Entidades', environment: 'Ambiente', fonts: 'Fontes', gui: 'Interface', items: 'Itens',
  locale: 'Idioma', models: 'Modelos', realistic: 'Realista', simplistic: 'Simples', themed: 'Temático', tweaks: 'Ajustes',
  'vanilla-like': 'Estilo vanilla', atmosphere: 'Atmosfera', bloom: 'Bloom', cartoon: 'Cartoon', fantasy: 'Fantasia',
  'semi-realistic': 'Semi-realista', shadows: 'Sombras', challenging: 'Desafiador', combat: 'Combate', kitchen_sink: 'Variado',
  lightweight: 'Leve', multiplayer: 'Multijogador', quests: 'Missões', audio: 'Áudio', 'core-shaders': 'Core shaders',
};
