/**
 * Exportadores: montam os arquivos finais no navegador com JSZip.
 *
 * Java:    .mrpack (Modrinth), .zip do CurseForge, perfil do Prism/MultiMC,
 *          datapack .zip, resource pack .zip e esqueleto de mod.
 * Bedrock: .mcaddon (BP + RP juntos) e .mcpack separados.
 * Todos:   projeto completo (.zip) com LEIA-ME, modelos .bbmodel e texturas editáveis.
 *
 * Licenças: só mods com licença que permite redistribuição vão DENTRO do arquivo;
 * os outros ficam como link (o .mrpack sempre usa links oficiais do Modrinth).
 */
import { LOADER_NAMES } from '../services/planner.js';
import { mapLimit } from '../services/http.js';
import { safeFileName } from '../ui/dom.js';
import { buildReadme, modsOf, splitByLicense } from './readme.js';
import { toBbmodel, toBedrockGeometry, blockBbmodel } from '../generators/models.js';

const enc = new TextEncoder();
const json = (obj) => `${JSON.stringify(obj, null, 2)}\n`;

function JSZipCtor() {
  if (!window.JSZip) throw new Error('A biblioteca JSZip não carregou. Recarregue a página.');
  return window.JSZip;
}

/** Adiciona um conjunto de arquivos {caminho: conteúdo} na pasta indicada do zip. */
function addFiles(zip, files, prefix = '') {
  Object.entries(files).forEach(([path, content]) => {
    zip.file(prefix ? `${prefix}/${path}` : path, content);
  });
}

async function finish(zip, filename, onProgress) {
  const blob = await zip.generateAsync(
    { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 }, mimeType: 'application/zip' },
    (meta) => onProgress && onProgress({ phase: 'zip', percent: meta.percent }),
  );
  return { blob, filename };
}

/** Zip de um único pacote (arquivos na raiz) — usado para .mcpack e datapack/resource pack. */
async function bundleZipBytes(bundle) {
  const zip = new (JSZipCtor())();
  addFiles(zip, bundle.files);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

const baseName = (pack) => safeFileName(pack.name, 'meu-pack');

/* ------------------------------------------------------------------ */
/* Bedrock                                                             */
/* ------------------------------------------------------------------ */

export async function exportMcaddon(pack, build, { onProgress } = {}) {
  const zip = new (JSZipCtor())();
  build.bundles.forEach((b) => addFiles(zip, b.files, b.folder));
  return finish(zip, `${baseName(pack)}.mcaddon`, onProgress);
}

export async function exportMcpack(pack, build, bundleId, { onProgress } = {}) {
  const bundle = build.bundles.find((b) => b.id === bundleId);
  if (!bundle) throw new Error('Pacote não encontrado.');
  const zip = new (JSZipCtor())();
  addFiles(zip, bundle.files);
  return finish(zip, `${baseName(pack)}_${bundleId.toUpperCase()}.mcpack`, onProgress);
}

/* ------------------------------------------------------------------ */
/* Java: download dos mods redistribuíveis                             */
/* ------------------------------------------------------------------ */

const jarCache = new Map();

async function sha1Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-1', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Baixa os arquivos dos mods que podem ir dentro do pack (do CDN oficial do Modrinth)
 * e confere o SHA-1. Os que falharem viram link no LEIA-ME.
 */
async function downloadMods(mods, onProgress) {
  let done = 0;
  const results = await mapLimit(mods, 4, async (m) => {
    const url = m.version.file.url;
    let bytes = jarCache.get(url);
    if (!bytes) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      bytes = new Uint8Array(await res.arrayBuffer());
      if (m.version.file.sha1) {
        const got = await sha1Hex(bytes);
        if (got !== m.version.file.sha1) throw new Error('arquivo corrompido (hash diferente)');
      }
      jarCache.set(url, bytes);
    }
    done += 1;
    onProgress && onProgress({ phase: 'download', done, total: mods.length, name: m.title });
    return { mod: m, bytes };
  });
  const ok = [];
  const failed = [];
  results.forEach((r, i) => {
    if (r && !r.__error) ok.push(r);
    else failed.push(mods[i]);
  });
  return { ok, failed };
}

/** Pasta de destino de cada tipo de projeto dentro da instância. */
function targetFolder(m) {
  switch (m.projectType) {
    case 'resourcepack': return 'resourcepacks';
    case 'shader': return 'shaderpacks';
    case 'datapack': return 'datapacks';
    default: return 'mods';
  }
}

/** Arquivos extras da instância: datapack/resource pack do ForjaPack e configs para carregá-los. */
async function instanceExtras(pack, build) {
  const files = {};
  const dp = build.bundles.find((b) => b.id === 'datapack');
  const rp = build.bundles.find((b) => b.id === 'resourcepack');
  const hasGlobalPacks = modsOf(pack).some((m) => m.slug === 'globalpacks');
  let rpName = null;
  if (dp) files[`datapacks/${dp.folder}.zip`] = await bundleZipBytes(dp);
  if (rp) {
    rpName = `${rp.folder}.zip`;
    files[`resourcepacks/${rpName}`] = await bundleZipBytes(rp);
  }
  if (rpName && hasGlobalPacks) {
    files['config/global_packs.toml'] = `# Gerado pelo ForjaPack: força o resource pack do pack.\n[resourcepacks]\n\trequired = [\n\t\t"resourcepacks/${rpName}"\n\t]\n`;
  } else if (rpName) {
    files['options.txt'] = `resourcePacks:["vanilla","file/${rpName}"]\n`;
  }
  return files;
}

function loaderVersionOrThrow(pack) {
  if (!pack.loaderVersion) throw new Error(`Não foi possível descobrir a versão do ${LOADER_NAMES[pack.loader] || 'loader'} para o ${pack.version}.`);
  return pack.loaderVersion;
}

/* ------------------------------------------------------------------ */
/* Java: .mrpack                                                       */
/* ------------------------------------------------------------------ */

export async function exportMrpack(pack, build, { onProgress } = {}) {
  const loaderVersion = loaderVersionOrThrow(pack);
  const mods = modsOf(pack);
  const files = [];
  const missing = [];
  mods.forEach((m) => {
    const file = m.version?.file;
    if (m.source !== 'modrinth' || !file?.url || !file.sha1 || !file.sha512) { missing.push(m.key); return; }
    const env = (side) => (side === 'unsupported' ? 'unsupported' : side === 'optional' ? 'optional' : 'required');
    files.push({
      path: `${targetFolder(m)}/${file.filename}`,
      hashes: { sha1: file.sha1, sha512: file.sha512 },
      env: { client: env(m.clientSide), server: m.serverSide === 'unknown' ? 'required' : env(m.serverSide) },
      downloads: [file.url],
      fileSize: file.size,
    });
  });
  const depKey = { forge: 'forge', neoforge: 'neoforge', fabric: 'fabric-loader' }[pack.loader];
  const index = {
    formatVersion: 1,
    game: 'minecraft',
    versionId: `1.0.${pack.build || 1}`,
    name: pack.name,
    summary: String(pack.description || '').slice(0, 250),
    files,
    dependencies: { minecraft: pack.version, [depKey]: loaderVersion },
  };
  const zip = new (JSZipCtor())();
  zip.file('modrinth.index.json', json(index));
  const extras = await instanceExtras(pack, build);
  addFiles(zip, extras, 'overrides');
  zip.file(`overrides/LEIA-ME - ${baseName(pack)}.txt`, buildReadme(pack, build, { format: 'Modrinth (.mrpack)', missing }));
  const out = await finish(zip, `${baseName(pack)}.mrpack`, onProgress);
  return { ...out, missing };
}

/* ------------------------------------------------------------------ */
/* Java: CurseForge .zip                                               */
/* ------------------------------------------------------------------ */

function modlistHtml(mods) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `<ul>\n${mods.map((m) => `<li><a href="${esc(m.url)}">${esc(m.title)}${m.author ? ` (by ${esc(m.author)})` : ''}</a></li>`).join('\n')}\n</ul>\n`;
}

export async function exportCurseForge(pack, build, { onProgress } = {}) {
  const loaderVersion = loaderVersionOrThrow(pack);
  const mods = modsOf(pack);
  const cfMods = mods.filter((m) => m.source === 'curseforge' && m.version?.fileId);
  const others = mods.filter((m) => !cfMods.includes(m));
  const { inside, linked } = splitByLicense(others);
  const { ok, failed } = await downloadMods(inside, onProgress);
  const zip = new (JSZipCtor())();
  zip.file('manifest.json', json({
    minecraft: { version: pack.version, modLoaders: [{ id: `${pack.loader}-${loaderVersion}`, primary: true }] },
    manifestType: 'minecraftModpack',
    manifestVersion: 1,
    name: pack.name,
    version: `1.0.${pack.build || 1}`,
    author: pack.author || 'ForjaPack',
    files: cfMods.map((m) => ({ projectID: Number(m.id), fileID: Number(m.version.fileId), required: true })),
    overrides: 'overrides',
  }));
  zip.file('modlist.html', modlistHtml(mods));
  ok.forEach(({ mod, bytes }) => zip.file(`overrides/${targetFolder(mod)}/${mod.version.file.filename}`, bytes));
  addFiles(zip, await instanceExtras(pack, build), 'overrides');
  const missing = [...linked, ...failed].map((m) => m.key);
  const embedded = [...ok.map((x) => x.mod.key), ...cfMods.map((m) => m.key)];
  zip.file(`overrides/LEIA-ME - ${baseName(pack)}.txt`, buildReadme(pack, build, { format: 'CurseForge (.zip)', embedded, missing }));
  const out = await finish(zip, `${baseName(pack)}-curseforge.zip`, onProgress);
  return { ...out, missing };
}

/* ------------------------------------------------------------------ */
/* Java: perfil do Prism Launcher / MultiMC                            */
/* ------------------------------------------------------------------ */

export async function exportPrism(pack, build, { onProgress } = {}) {
  const loaderVersion = loaderVersionOrThrow(pack);
  const mods = modsOf(pack);
  const { inside, linked } = splitByLicense(mods);
  const { ok, failed } = await downloadMods(inside, onProgress);
  const root = baseName(pack);
  const zip = new (JSZipCtor())();
  const components = [{ uid: 'net.minecraft', version: pack.version, important: true }];
  if (pack.loader === 'forge') components.push({ uid: 'net.minecraftforge', version: loaderVersion });
  else if (pack.loader === 'neoforge') components.push({ uid: 'net.neoforged', version: loaderVersion });
  else components.push({ uid: 'net.fabricmc.fabric-loader', version: loaderVersion });
  zip.file(`${root}/mmc-pack.json`, json({ components, formatVersion: 1 }));
  zip.file(`${root}/instance.cfg`, [
    'InstanceType=OneSix',
    `name=${pack.name.replace(/[\r\n]/g, ' ')}`,
    'iconKey=default',
    `notes=Criado com o ForjaPack — ${pack.edition === 'java' ? 'Java' : 'Bedrock'} ${pack.version}`,
    '',
  ].join('\n'));
  ok.forEach(({ mod, bytes }) => zip.file(`${root}/.minecraft/${targetFolder(mod)}/${mod.version.file.filename}`, bytes));
  addFiles(zip, await instanceExtras(pack, build), `${root}/.minecraft`);
  const missing = [...linked, ...failed].map((m) => m.key);
  zip.file(`${root}/LEIA-ME.txt`, buildReadme(pack, build, { format: 'Perfil do Prism Launcher / MultiMC (.zip)', embedded: ok.map((x) => x.mod.key), missing }));
  const out = await finish(zip, `${root}-prism.zip`, onProgress);
  return { ...out, missing };
}

/* ------------------------------------------------------------------ */
/* Pacotes avulsos e projeto completo                                  */
/* ------------------------------------------------------------------ */

export async function exportBundleZip(pack, build, bundleId, { onProgress } = {}) {
  const bundle = build.bundles.find((b) => b.id === bundleId);
  if (!bundle) throw new Error('Pacote não encontrado.');
  const zip = new (JSZipCtor())();
  addFiles(zip, bundle.files, bundleId === 'mod' ? bundle.folder : '');
  return finish(zip, `${bundle.folder}.zip`, onProgress);
}

/** Projeto completo: todos os pacotes em pastas + LEIA-ME + modelos/texturas editáveis. */
export async function exportProject(pack, build, { onProgress } = {}) {
  const zip = new (JSZipCtor())();
  const root = baseName(pack);
  build.bundles.forEach((b) => addFiles(zip, b.files, `${root}/${b.folder}`));
  const ns = build.ns;
  build.assets.items.forEach(({ item, texture }) => zip.file(`${root}/editaveis/texturas/itens/${item.id}.png`, texture.toPNG()));
  build.assets.blocks.forEach(({ block, texture }) => {
    zip.file(`${root}/editaveis/texturas/blocos/${block.id}.png`, texture.toPNG());
    zip.file(`${root}/editaveis/modelos/${block.id}.bbmodel`, json(blockBbmodel({ id: block.id, name: block.name, textureDataUrl: texture.toDataURL() })));
  });
  build.assets.mobs.forEach(({ mob, model, texture }) => {
    zip.file(`${root}/editaveis/texturas/criaturas/${mob.id}.png`, texture.toPNG());
    zip.file(`${root}/editaveis/modelos/${mob.id}.bbmodel`, json(toBbmodel(model, { ns, id: mob.id, name: mob.name, textureDataUrl: texture.toDataURL() })));
    zip.file(`${root}/editaveis/modelos/${mob.id}.geo.json`, json(toBedrockGeometry(model, ns, mob.id)));
  });
  zip.file(`${root}/plano.json`, json({ name: pack.name, edition: pack.edition, version: pack.version, loader: pack.loader, description: pack.description, plan: pack.plan }));
  zip.file(`${root}/LEIA-ME.txt`, buildReadme(pack, build, { format: 'Projeto completo (para editar)' }));
  return finish(zip, `${root}-projeto.zip`, onProgress);
}

export function exportReadme(pack, build) {
  const text = buildReadme(pack, build, {});
  return { blob: new Blob([enc.encode(text)], { type: 'text/plain;charset=utf-8' }), filename: `LEIA-ME - ${baseName(pack)}.txt` };
}

/** Lista de exportações disponíveis para o pack (usada pela interface). */
export function exportOptions(pack, build) {
  const has = (id) => build.bundles.some((b) => b.id === id);
  if (pack.edition === 'bedrock') {
    return [
      { id: 'mcaddon', label: '.mcaddon', desc: 'Addon completo (BP + RP). Abre direto no Minecraft.', icon: 'package', primary: true },
      { id: 'mcpack-bp', label: 'BP .mcpack', desc: 'Só o pacote de comportamento.', icon: 'box' },
      { id: 'mcpack-rp', label: 'RP .mcpack', desc: 'Só o pacote de recursos (texturas e modelos).', icon: 'image' },
      { id: 'project', label: 'Projeto .zip', desc: 'Tudo em pastas + modelos .bbmodel para editar.', icon: 'folder' },
      { id: 'readme', label: 'LEIA-ME.txt', desc: 'Lista do conteúdo e como instalar.', icon: 'file' },
    ];
  }
  const opts = [
    { id: 'mrpack', label: '.mrpack', desc: 'Modrinth App, Prism, ATLauncher… baixa todos os mods sozinho.', icon: 'package', primary: true },
    { id: 'curseforge', label: 'CurseForge .zip', desc: 'Importar no app do CurseForge.', icon: 'box' },
    { id: 'prism', label: 'Perfil Prism/MultiMC', desc: 'Instância pronta com os mods que podem ser redistribuídos.', icon: 'layers' },
  ];
  if (has('datapack')) opts.push({ id: 'datapack', label: 'Datapack .zip', desc: 'Para colocar num mundo sem o modpack.', icon: 'scroll' });
  if (has('resourcepack')) opts.push({ id: 'resourcepack', label: 'Resource pack .zip', desc: 'Texturas e modelos dos itens novos.', icon: 'image' });
  if (has('mod')) opts.push({ id: 'mod', label: 'Esqueleto de mod', desc: 'Código-fonte dos blocos novos para compilar.', icon: 'hammer' });
  opts.push({ id: 'project', label: 'Projeto .zip', desc: 'Tudo em pastas + modelos .bbmodel para editar.', icon: 'folder' });
  opts.push({ id: 'readme', label: 'LEIA-ME.txt', desc: 'Lista do conteúdo e como instalar.', icon: 'file' });
  return opts;
}

/** Executa uma exportação pelo id. */
export async function runExport(id, pack, build, opts = {}) {
  switch (id) {
    case 'mcaddon': return exportMcaddon(pack, build, opts);
    case 'mcpack-bp': return exportMcpack(pack, build, 'bp', opts);
    case 'mcpack-rp': return exportMcpack(pack, build, 'rp', opts);
    case 'mrpack': return exportMrpack(pack, build, opts);
    case 'curseforge': return exportCurseForge(pack, build, opts);
    case 'prism': return exportPrism(pack, build, opts);
    case 'datapack': return exportBundleZip(pack, build, 'datapack', opts);
    case 'resourcepack': return exportBundleZip(pack, build, 'resourcepack', opts);
    case 'mod': return exportBundleZip(pack, build, 'mod', opts);
    case 'project': return exportProject(pack, build, opts);
    case 'readme': return exportReadme(pack, build);
    default: throw new Error(`Exportação desconhecida: ${id}`);
  }
}
