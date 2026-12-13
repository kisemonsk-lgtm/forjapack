/**
 * Validação de todos os arquivos antes de exportar.
 *
 * - JSON: sintaxe (com linha e coluna do erro) e estrutura básica dos arquivos principais.
 * - manifest.json do Bedrock: UUIDs, versões e módulos.
 * - pack.mcmeta do Java: pack_format.
 * - .lang: linhas "chave=valor".
 * - .mcfunction: comandos sem "/" no começo e sem linhas quebradas.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Converte a posição de um erro em linha e coluna. */
function lineCol(text, pos) {
  const before = text.slice(0, Math.max(0, pos));
  const lines = before.split('\n');
  return { line: lines.length, col: lines[lines.length - 1].length + 1 };
}

/**
 * Valida um texto JSON.
 * @returns {{ok:true, value:any} | {ok:false, message:string, line:number, col:number}}
 */
export function parseJsonDetailed(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (err) {
    const msg = String(err.message || err);
    let line = 1;
    let col = 1;
    const lc = msg.match(/line (\d+) column (\d+)/i);
    const pos = msg.match(/position (\d+)/i);
    if (lc) { line = Number(lc[1]); col = Number(lc[2]); } else if (pos) ({ line, col } = lineCol(text, Number(pos[1])));
    else if (/end of (JSON )?(data|input)/i.test(msg)) ({ line, col } = lineCol(text, text.length));
    return { ok: false, message: translateJsonError(msg), line, col };
  }
}

function translateJsonError(msg) {
  if (/Unexpected end|end of (JSON )?(data|input)/i.test(msg)) return 'O arquivo terminou antes da hora (falta fechar } ou ]).';
  if (/Unexpected token|unexpected character|Unexpected non-whitespace/i.test(msg)) {
    const tok = msg.match(/token '?(.)'?|character/i);
    return `Caractere inesperado${tok && tok[1] ? ` "${tok[1]}"` : ''} — confira vírgulas, aspas e chaves.`;
  }
  if (/Expected ',' or '}'|expected ',' or '}'/i.test(msg)) return "Falta uma vírgula ou um '}' depois de um valor.";
  if (/Expected ',' or ']'|expected ',' or ']'/i.test(msg)) return "Falta uma vírgula ou um ']' depois de um valor.";
  if (/Expected ':'|expected ':'|colon/i.test(msg)) return "Falta ':' entre o nome da propriedade e o valor.";
  if (/double-quoted property name|property name/i.test(msg)) return 'Nome de propriedade inválido (use aspas duplas e não deixe vírgula sobrando).';
  if (/Bad control character|control character/i.test(msg)) return 'Há uma quebra de linha ou tab dentro de um texto (use \\n).';
  return `JSON inválido: ${msg}`;
}

const isVer3 = (v) => Array.isArray(v) && v.length === 3 && v.every((n) => Number.isInteger(n) && n >= 0);

function checkBedrockManifest(m, push) {
  if (m.format_version !== 2 && m.format_version !== 3) push('format_version do manifest deve ser 2.');
  const h = m.header || {};
  if (!h.name) push('header.name está vazio.');
  if (!UUID_RE.test(h.uuid || '')) push('header.uuid não é um UUID válido.');
  if (!isVer3(h.version)) push('header.version deve ser [x, y, z].');
  if (!isVer3(h.min_engine_version)) push('header.min_engine_version deve ser [1, x, y].');
  if (!Array.isArray(m.modules) || !m.modules.length) push('O manifest precisa de pelo menos um módulo.');
  const uuids = new Set([h.uuid]);
  (m.modules || []).forEach((mod, i) => {
    if (!['data', 'resources', 'script', 'skin_pack', 'world_template'].includes(mod.type)) push(`Módulo ${i + 1}: tipo "${mod.type}" desconhecido.`);
    if (!UUID_RE.test(mod.uuid || '')) push(`Módulo ${i + 1}: UUID inválido.`);
    if (uuids.has(mod.uuid)) push(`Módulo ${i + 1}: UUID repetido (cada módulo precisa de um UUID próprio).`);
    uuids.add(mod.uuid);
    if (mod.type === 'script' && !mod.entry) push('Módulo de script sem "entry".');
  });
  (m.dependencies || []).forEach((d, i) => {
    if (d.module_name) {
      if (!/^\d+\.\d+\.\d+(-beta)?$/.test(d.version || '')) push(`Dependência ${d.module_name}: versão inválida "${d.version}".`);
    } else if (!UUID_RE.test(d.uuid || '')) push(`Dependência ${i + 1}: UUID inválido.`);
  });
}

function checkMcmeta(m, push) {
  const p = m.pack;
  if (!p || typeof p !== 'object') { push('Falta o objeto "pack".'); return; }
  if (!Number.isInteger(p.pack_format) && !Array.isArray(p.min_format) && !Number.isInteger(p.min_format)) push('pack_format ausente ou inválido.');
  if (p.description === undefined) push('Falta "description".');
}

function checkBedrockContent(path, v, push) {
  const get = (k) => v[k];
  if (path.startsWith('items/')) {
    const it = get('minecraft:item');
    if (!it?.description?.identifier) push('Item sem description.identifier.');
    else if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(it.description.identifier)) push(`Identificador inválido: ${it.description.identifier}`);
    if (!it?.components || !Object.keys(it.components).length) push('Item sem componentes.');
  } else if (path.startsWith('blocks/')) {
    if (!get('minecraft:block')?.description?.identifier) push('Bloco sem description.identifier.');
  } else if (path.startsWith('entities/')) {
    const e = get('minecraft:entity');
    if (!e?.description?.identifier) push('Entidade sem description.identifier.');
    if (!e?.components?.['minecraft:health']) push('Entidade sem "minecraft:health".');
  } else if (path.startsWith('recipes/')) {
    const key = Object.keys(v).find((k) => k.startsWith('minecraft:recipe_'));
    if (!key) push('Receita sem tipo (minecraft:recipe_shaped, _shapeless ou _furnace).');
    else if (!v[key]?.description?.identifier) push('Receita sem identificador.');
  } else if (path.startsWith('loot_tables/')) {
    if (!Array.isArray(v.pools)) push('Tabela de saque sem "pools".');
  } else if (path.startsWith('spawn_rules/')) {
    if (!v['minecraft:spawn_rules']?.conditions?.length) push('Regra de spawn sem condições.');
  }
}

function checkLang(text, push) {
  text.split('\n').forEach((line, i) => {
    const l = line.replace(/\r$/, '');
    if (!l.trim() || l.trim().startsWith('##')) return;
    if (!/^[^=\s][^=]*=/.test(l)) push(`Linha ${i + 1}: use o formato chave=valor.`, i + 1);
  });
}

function checkFunction(text, push) {
  text.split('\n').forEach((line, i) => {
    const l = line.trim();
    if (!l || l.startsWith('#')) return;
    if (l.startsWith('/')) push(`Linha ${i + 1}: comandos em .mcfunction não levam "/" no começo.`, i + 1);
    const opens = (l.match(/[{[]/g) || []).length;
    const closes = (l.match(/[}\]]/g) || []).length;
    if (opens !== closes) push(`Linha ${i + 1}: chaves/colchetes desbalanceados.`, i + 1);
  });
}

/**
 * Valida um conjunto de arquivos.
 * @param {Record<string, string|Uint8Array>} files
 * @param {{kind:'bedrock-bp'|'bedrock-rp'|'datapack'|'resourcepack'|'mod', label:string}} meta
 * @returns {{path:string, label:string, line:number, col:number, message:string, level:'error'|'warn'}[]}
 */
export function validateFiles(files, meta) {
  const issues = [];
  Object.entries(files).forEach(([path, content]) => {
    if (typeof content !== 'string') {
      if (/\.png$/i.test(path) && !(content instanceof Uint8Array && content[0] === 137 && content[1] === 80)) {
        issues.push({ path, label: meta.label, line: 1, col: 1, message: 'Imagem PNG inválida.', level: 'error' });
      }
      return;
    }
    const push = (message, line = 1, col = 1, level = 'error') => issues.push({ path, label: meta.label, line, col, message, level });
    if (/\.(json|mcmeta)$/i.test(path)) {
      const r = parseJsonDetailed(content);
      if (!r.ok) { push(r.message, r.line, r.col); return; }
      const v = r.value;
      if (path === 'manifest.json' && meta.kind.startsWith('bedrock')) checkBedrockManifest(v, (m) => push(m));
      else if (path === 'pack.mcmeta') checkMcmeta(v, (m) => push(m));
      else if (meta.kind === 'bedrock-bp') checkBedrockContent(path, v, (m) => push(m));
    } else if (/\.lang$/i.test(path)) {
      checkLang(content, (m, line) => push(m, line));
    } else if (/\.mcfunction$/i.test(path)) {
      checkFunction(content, (m, line) => push(m, line));
    } else if (/\.js$/i.test(path)) {
      // Checagem leve de sintaxe: o navegador compila o script sem executá-lo.
      try {
        const body = content
          .replace(/^\s*import[\s\S]*?from\s*['"][^'"]+['"];?/gm, '')
          .replace(/^\s*import\s*['"][^'"]+['"];?/gm, '')
          .replace(/^\s*export\s+(default\s+)?/gm, '');
        // eslint-disable-next-line no-new-func
        new Function(body);
      } catch (err) {
        push(`Erro de sintaxe no script: ${err.message}`, 1, 1, /await|import|export/.test(err.message) ? 'warn' : 'error');
      }
    }
  });
  return issues;
}

export function isUuid(v) {
  return UUID_RE.test(String(v || ''));
}
