/**
 * Addons e mods "por link": conteúdo de sites sem API pública (MCPEDL, Planet Minecraft…)
 * que o usuário escolhe no próprio site e cola no pack.
 *
 * O ForjaPack não lê esses sites sozinho. Eles não oferecem API pública e não permitem
 * leitura direta pelo navegador. Por isso:
 *  - o plano sugere buscas prontas (abrem o site numa nova aba);
 *  - o usuário cola o link do addon escolhido;
 *  - o addon entra no plano como "só link" e aparece no LEIA-ME para baixar no site original.
 */

/** Nome amigável de cada site conhecido (por domínio). */
const SITE_NAMES = [
  [/(^|\.)mcpedl\.com$/, 'MCPEDL'],
  [/(^|\.)curseforge\.com$/, 'CurseForge'],
  [/(^|\.)modrinth\.com$/, 'Modrinth'],
  [/(^|\.)planetminecraft\.com$/, 'Planet Minecraft'],
  [/(^|\.)minecraft\.net$/, 'Minecraft.net'],
  [/(^|\.)github\.com$/, 'GitHub'],
  [/(^|\.)mediafire\.com$/, 'MediaFire'],
  [/(^|\.)drive\.google\.com$/, 'Google Drive'],
  [/(^|\.)mcpeaddons\.com$/, 'MCPE Addons'],
  [/(^|\.)9minecraft\.net$/, '9Minecraft'],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, 'YouTube'],
];

/** Nome do site de um link (ou o próprio domínio, se for desconhecido). */
export function siteName(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    const known = SITE_NAMES.find(([re]) => re.test(host));
    return known ? known[1] : host;
  } catch {
    return 'Link';
  }
}

/** Rótulo da origem de um mod/addon do plano: "Modrinth", "CurseForge", "MCPEDL"… */
export function sourceLabel(m) {
  if (m.source === 'modrinth') return 'Modrinth';
  if (m.source === 'curseforge') return 'CurseForge';
  return m.site || siteName(m.url);
}

/**
 * Confere um link colado pelo usuário.
 * @returns {{ok: true, url: string} | {ok: false, error: string}}
 */
export function checkLink(raw) {
  const text = String(raw || '').trim();
  if (!text) return { ok: false, error: 'Cole o link da página do addon.' };
  let u;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
  } catch {
    return { ok: false, error: 'Isso não parece um link. Copie o endereço da página do addon (começa com https://).' };
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, error: 'Use um link que comece com https://' };
  if (!u.hostname.includes('.')) return { ok: false, error: 'Link incompleto: falta o site (ex.: mcpedl.com).' };
  u.hash = '';
  return { ok: true, url: u.href };
}

/** Sugere um nome a partir do link (ex.: …/dragon-mounts-addon/ → "Dragon Mounts Addon"). */
export function titleFromUrl(url) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean);
    const generic = /^(addons?|mods?|maps?|texture-packs?|projects?|minecraft|minecraft-bedrock|mc-mods|download|files|file|data-packs?|mod|texture-pack)$/i;
    const slug = [...parts].reverse().find((p) => !generic.test(p) && !/^\d+$/.test(p)) || '';
    const words = decodeURIComponent(slug).replace(/\.(html?|php)$/i, '').split(/[-_+\s]+/).filter(Boolean);
    if (!words.length) return siteName(url);
    return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ').slice(0, 80);
  } catch {
    return 'Addon';
  }
}

/** Entrada do plano para um addon/mod que só existe como link. */
export function makeLinkEntry({ url, title, note = '', edition }) {
  const site = siteName(url);
  return {
    key: `link:${url}`,
    source: 'link',
    id: `link:${url}`,
    slug: '',
    title: String(title || titleFromUrl(url)).trim().slice(0, 80),
    description: '',
    icon: '',
    downloads: null,
    author: '',
    projectType: edition === 'bedrock' ? 'addon' : 'mod',
    url,
    site,
    license: { id: 'link', label: `Baixar no site original (${site})`, redistributable: false },
    clientSide: 'required',
    serverSide: 'required',
    categories: [],
    version: null,
    reason: String(note || '').trim().slice(0, 240) || `Escolhido por você no ${site}.`,
    priority: 'recommended',
    auto: null,
    dependencyOf: [],
    status: 'approved',
    removedReason: '',
  };
}

/** Busca de addons no MCPEDL (abre o site numa nova aba). */
export function mcpedlSearchUrl(query) {
  const q = String(query || '').trim();
  return q ? `https://mcpedl.com/addons/?q=${encodeURIComponent(q)}&sort=relevance` : 'https://mcpedl.com/addons/';
}

/** Link do Modrinth → slug do projeto (para Java, o ForjaPack confere a versão pela API). */
export function modrinthSlugFromUrl(url) {
  try {
    const u = new URL(url);
    if (!/(^|\.)modrinth\.com$/.test(u.hostname)) return null;
    const m = u.pathname.match(/^\/(?:mod|plugin|datapack|resourcepack|shader|modpack|project)\/([a-z0-9_.-]+)/i);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}
