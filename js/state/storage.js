/**
 * Armazenamento no navegador.
 * - Packs: IndexedDB (cabe muito mais que o localStorage; texturas e arquivos editados ficam aqui).
 *   Se o IndexedDB não estiver disponível (ex.: navegação privada antiga), usa localStorage.
 * - Configurações: localStorage.
 * - Cache com validade: localStorage.
 */

const DB_NAME = 'forjapack';
const DB_VERSION = 1;
const STORE = 'packs';
const LS_PACKS = 'forjapack:packs';
const LS_SETTINGS = 'forjapack:settings';
const LS_CACHE = 'forjapack:cache:';

let dbPromise = null;

function openDb() {
  if (!('indexedDB' in window)) return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

function idbRequest(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    const req = fn(store);
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function lsReadPacks() {
  try { return JSON.parse(localStorage.getItem(LS_PACKS) || '[]'); } catch { return []; }
}
function lsWritePacks(list) {
  localStorage.setItem(LS_PACKS, JSON.stringify(list));
}

/** Lista todos os packs salvos, do mais recente para o mais antigo. */
export async function listPacks() {
  const db = await openDb();
  const list = db ? await idbRequest(db, 'readonly', (s) => s.getAll()) : lsReadPacks();
  return (list || []).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

export async function getPack(id) {
  const db = await openDb();
  if (db) return (await idbRequest(db, 'readonly', (s) => s.get(id))) || null;
  return lsReadPacks().find((p) => p.id === id) || null;
}

/** Salva (cria ou atualiza) um pack. Retorna o pack salvo. */
export async function savePack(pack) {
  const copy = JSON.parse(JSON.stringify(pack));
  copy.updatedAt = new Date().toISOString();
  if (!copy.createdAt) copy.createdAt = copy.updatedAt;
  const db = await openDb();
  if (db) {
    await idbRequest(db, 'readwrite', (s) => s.put(copy));
  } else {
    const list = lsReadPacks().filter((p) => p.id !== copy.id);
    list.push(copy);
    lsWritePacks(list);
  }
  return copy;
}

export async function deletePack(id) {
  const db = await openDb();
  if (db) await idbRequest(db, 'readwrite', (s) => s.delete(id));
  else lsWritePacks(lsReadPacks().filter((p) => p.id !== id));
}

/** Duplica um pack com um novo id e nome "(cópia)". */
export async function duplicatePack(id) {
  const original = await getPack(id);
  if (!original) throw new Error('Pack não encontrado.');
  const copy = JSON.parse(JSON.stringify(original));
  copy.id = newId();
  copy.name = `${original.name} (cópia)`;
  copy.createdAt = null;
  // Packs Bedrock duplicados precisam de UUIDs novos para não conflitar no jogo.
  delete copy.uuids;
  return savePack(copy);
}

export function newId() {
  return (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
}

/* ---------------- Configurações ---------------- */

const DEFAULT_SETTINGS = {
  aiProvider: 'anthropic',     // anthropic | openai | gemini | compatible | none
  aiKey: '',
  aiModel: '',
  aiBaseUrl: '',
  aiEffort: 'medium',
  curseforgeKey: '',
  curseforgeProxy: '',
  showSnapshots: false,
  author: '',
};

export function getSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(LS_SETTINGS) || '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  localStorage.setItem(LS_SETTINGS, JSON.stringify(next));
  return next;
}

/* ---------------- Cache com validade ---------------- */

export function cacheGet(key) {
  try {
    const raw = localStorage.getItem(LS_CACHE + key);
    if (!raw) return null;
    const { exp, value } = JSON.parse(raw);
    if (exp && Date.now() > exp) {
      localStorage.removeItem(LS_CACHE + key);
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

export function cacheSet(key, value, ttlMs = 6 * 60 * 60 * 1000) {
  try {
    localStorage.setItem(LS_CACHE + key, JSON.stringify({ exp: Date.now() + ttlMs, value }));
  } catch {
    // Cache cheio: limpa o cache antigo e segue sem guardar.
    clearCache();
  }
}

export function clearCache() {
  Object.keys(localStorage)
    .filter((k) => k.startsWith(LS_CACHE))
    .forEach((k) => localStorage.removeItem(k));
}
