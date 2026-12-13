/**
 * Planejador do pack.
 *
 * Lê a edição, a versão, o loader e a descrição e monta um PLANO:
 *  - lista de mods/addons prontos (com motivo de cada um),
 *  - dependências que faltam (adicionadas automaticamente),
 *  - conflitos conhecidos e licenças,
 *  - conteúdo que será criado do zero (itens, blocos, criaturas, receitas).
 *
 * Com chave de IA: a IA escreve o plano (JSON validado) e o ForjaPack confere tudo nas APIs.
 * Sem chave: um planejador automático por temas/palavras-chave faz o mesmo trabalho.
 */
import { generateJson, isAiConfigured, aiLabel, currentModel } from './ai.js';
import { searchProjects, getProjects, getCompatibleVersion, getVersions } from './modrinth.js';
import { hasCurseForge, searchCurseForge, getCompatibleFile, getCurseForgeMods } from './curseforge.js';
import { mapLimit } from './http.js';
import { sanitizeCustom, makeNamespace } from './sanitize.js';
import {
  THEMES, GENERIC_THEME, PERFORMANCE_MODS, ESSENTIAL_MODS, FABRIC_EXTRAS, SHADER_SETUP,
  ABILITIES, ITEM_STYLES, BLOCK_STYLES, MOB_MODELS,
} from '../data/themes.js';
import { HARD_CONFLICTS, FUNCTION_GROUPS } from '../data/conflicts.js';
import { VANILLA_ITEM_IDS } from '../data/vanilla.js';

export const LOADER_NAMES = { forge: 'Forge', neoforge: 'NeoForge', fabric: 'Fabric' };

export function planSteps(edition, useAi) {
  return [
    { id: 'read', label: 'Lendo a descrição' },
    { id: 'think', label: useAi ? `Pedindo o plano à IA (${aiLabel()})` : 'Identificando temas e estilo do pack' },
    { id: 'search', label: edition === 'java' ? 'Buscando mods no Modrinth' : 'Buscando addons prontos' },
    { id: 'deps', label: 'Verificando compatibilidade e dependências' },
    { id: 'check', label: 'Checando conflitos e licenças' },
    { id: 'custom', label: 'Planejando o conteúdo criado do zero' },
  ];
}

/* ------------------------------------------------------------------ */
/* Análise da descrição                                                */
/* ------------------------------------------------------------------ */

export function normalizeText(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const LIGHT_WORDS = ['leve', 'celular', 'fraco', 'otimizado', 'otimizada', 'otimizacao', 'fps', 'performance', 'desempenho', 'rapido', 'pc ruim', 'notebook', 'mobile', 'lightweight', 'low end', 'potato', 'android', 'iphone', 'tablet'];
const SHADER_WORDS = ['shader', 'shaders', 'grafico bonito', 'graficos bonitos', 'realista', 'iluminacao', 'graphics'];
const MANY_WORDS = ['muitos mods', 'pesado', 'enorme', 'gigante', 'completo', 'kitchen sink', 'tudo'];
const FEW_WORDS = ['poucos mods', 'simples', 'basico', 'minimo', 'vanilla plus', 'vanilla+'];

const WORD_NUMBERS = { dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, cem: 100 };

export function analyzeDescription(description) {
  const text = ` ${normalizeText(description).replace(/[^a-z0-9+ ]+/g, ' ')} `;
  const has = (w) => text.includes(` ${w} `) || (w.includes(' ') && text.includes(w));
  const themes = THEMES
    .map((t) => ({ theme: t, score: t.keywords.reduce((acc, k) => acc + (has(k) ? (k.includes(' ') ? 2 : 1) : 0), 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const lightweight = LIGHT_WORDS.some(has);
  const wantsShaders = SHADER_WORDS.some(has) || themes.some((t) => t.theme.id === 'shaders');

  let explicitCount = null;
  const m = text.match(/(\d{1,3})\s*(mods?|addons?|itens|coisas)/) || text.match(/(?:uns|umas|cerca de|mais ou menos|ate|uns)\s+(\d{1,3})/);
  if (m) explicitCount = parseInt(m[1], 10);
  if (!explicitCount) {
    const wm = text.match(/(dez|quinze|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|cem)\s+mods/);
    if (wm) explicitCount = WORD_NUMBERS[wm[1]];
  }
  let targetCount = explicitCount || (MANY_WORDS.some(has) ? 60 : FEW_WORDS.some(has) ? 12 : lightweight ? 15 : 25);
  targetCount = Math.max(5, Math.min(150, targetCount));
  return { themes: themes.map((t) => t.theme).filter((t) => t.id !== 'shaders'), lightweight, wantsShaders, targetCount, explicitCount };
}

/* ------------------------------------------------------------------ */
/* Entradas de mod do plano                                            */
/* ------------------------------------------------------------------ */

export function makeEntry(project, version, extra = {}) {
  return {
    key: `${project.source}:${project.id}`,
    ...project,
    version,
    reason: extra.reason || '',
    priority: extra.priority || 'recommended',
    auto: extra.auto || null,
    dependencyOf: extra.dependencyOf || [],
    status: 'approved',
    removedReason: '',
  };
}

const ESSENTIAL_REASONS = {
  jei: 'Mostra a receita de qualquer item — essencial quando há muitos mods.',
  emi: 'Mostra a receita de qualquer item — essencial quando há muitos mods.',
  appleskin: 'Mostra quanto cada comida recupera de fome e saturação.',
  jade: 'Mostra o nome e o mod do bloco ou criatura para onde você olha.',
  'xaeros-minimap': 'Minimapa com marcadores para não se perder.',
  'mouse-tweaks': 'Deixa mais fácil mover e organizar itens no inventário.',
  controlling: 'Ajuda a resolver teclas repetidas entre mods.',
  modmenu: 'Lista os mods instalados e abre as configurações de cada um (Fabric).',
  globalpacks: 'Carrega automaticamente o datapack e o resource pack criados pelo ForjaPack em todos os mundos.',
};

/** Contexto de compatibilidade usado nas buscas. */
function ctxOf(input) {
  return { version: input.version, loader: input.loader, edition: input.edition };
}

/**
 * Resolve uma lista de "pedidos" de mod ({slug?, search?, kind, reason, priority, auto})
 * para entradas reais com arquivo compatível. Pedidos sem versão compatível viram notas.
 */
async function resolveModrinthRequests(requests, input, existing, notes, signal) {
  const ctx = ctxOf(input);
  const have = new Set(existing.map((e) => e.id));
  const haveSlug = new Set(existing.map((e) => e.slug));
  const out = [];

  // 1) Pedidos com slug: busca os projetos em lote.
  const slugs = [...new Set(requests.filter((r) => r.slug).map((r) => r.slug.toLowerCase().trim()))];
  const projects = slugs.length ? await getProjects(slugs).catch(() => []) : [];
  const bySlug = new Map(projects.map((p) => [p.slug, p]));
  const byIdOrSlug = (s) => bySlug.get(s) || projects.find((p) => p.id === s);

  const results = await mapLimit(requests, 6, async (req) => {
    if (signal?.aborted) return null;
    const kind = req.kind || 'mod';
    let project = req.slug ? byIdOrSlug(req.slug.toLowerCase().trim()) : null;
    let version = null;
    if (project && project.projectType !== kind && !(kind === 'mod' && project.projectType === 'mod')) {
      // O slug existe mas é de outro tipo; trata como o tipo real do projeto.
    }
    if (project) {
      version = await getCompatibleVersion(project.id, { ...ctx, projectType: project.projectType }).catch(() => null);
      if (!version && !req.search) {
        notes.push(`${project.title} não tem versão para ${input.version}${kind === 'mod' ? ` + ${LOADER_NAMES[input.loader]}` : ''}; ficou de fora.`);
        return null;
      }
    }
    if ((!project || !version) && req.search) {
      const res = await searchProjects({ query: req.search, ...ctx, projectType: kind, limit: 8, signal }).catch(() => ({ hits: [] }));
      const candidate = res.hits.find((h) => !have.has(h.id) && !haveSlug.has(h.slug) && !h.categories.includes('library'));
      if (!candidate) {
        notes.push(`Nenhum ${kind === 'mod' ? 'mod' : kind} compatível encontrado para "${req.search}".`);
        return null;
      }
      project = candidate;
      version = await getCompatibleVersion(project.id, { ...ctx, projectType: project.projectType }).catch(() => null);
    }
    if (!project || !version || !version.file) return null;
    return makeEntry(project, version, {
      reason: req.reason || project.description,
      priority: req.priority,
      auto: req.auto,
    });
  });

  for (const e of results) {
    if (!e || e.__error) continue;
    if (have.has(e.id)) continue;
    have.add(e.id);
    haveSlug.add(e.slug);
    out.push(e);
  }
  return out;
}

/**
 * Adiciona dependências obrigatórias que faltam (recursivo).
 * Se uma dependência não existir para a versão/loader, o mod que precisa dela é removido.
 */
export async function resolveDependencies(entries, input, warnings) {
  const ctx = ctxOf(input);
  const byId = new Map(entries.map((e) => [e.id, e]));
  let queue = entries.filter((e) => e.status === 'approved' && e.source === 'modrinth');

  for (let depth = 0; depth < 6 && queue.length; depth += 1) {
    // Dependências que só informam version_id: descobre o projeto.
    const versionOnly = [];
    queue.forEach((e) => (e.version?.dependencies || []).forEach((d) => {
      if (d.type === 'required' && !d.projectId && d.versionId) versionOnly.push(d);
    }));
    if (versionOnly.length) {
      const vs = await getVersions(versionOnly.map((d) => d.versionId)).catch(() => []);
      versionOnly.forEach((d) => { d.projectId = vs.find((v) => v.id === d.versionId)?.projectId || null; });
    }

    const missing = new Map();
    queue.forEach((e) => (e.version?.dependencies || []).forEach((d) => {
      if (d.type !== 'required' || !d.projectId) return;
      const dep = byId.get(d.projectId);
      if (dep) {
        if (!dep.dependencyOf.includes(e.title)) dep.dependencyOf.push(e.title);
        if (dep.status === 'removed' && dep.removedReason.startsWith('Conflito')) return;
        if (dep.status === 'removed') { dep.status = 'approved'; dep.removedReason = ''; }
        return;
      }
      if (!missing.has(d.projectId)) missing.set(d.projectId, []);
      missing.get(d.projectId).push(e);
    }));
    if (!missing.size) break;

    const projects = await getProjects([...missing.keys()]).catch(() => []);
    const added = await mapLimit(projects, 6, async (p) => {
      const v = await getCompatibleVersion(p.id, { ...ctx, projectType: p.projectType }).catch(() => null);
      return { p, v };
    });
    const next = [];
    added.forEach((res) => {
      if (!res || res.__error) return;
      const parents = missing.get(res.p.id) || [];
      if (!res.v || !res.v.file) {
        parents.forEach((parent) => {
          parent.status = 'removed';
          parent.removedReason = `Precisa de ${res.p.title}, que não tem versão para ${input.version}.`;
          warnings.push({ level: 'warn', text: `${parent.title} foi removido: precisa de ${res.p.title}, que não existe para ${input.version} + ${LOADER_NAMES[input.loader]}.` });
        });
        return;
      }
      const entry = makeEntry(res.p, res.v, {
        reason: `Dependência obrigatória de ${parents.map((x) => x.title).join(', ')}.`,
        priority: 'core',
        auto: 'dependency',
        dependencyOf: parents.map((x) => x.title),
      });
      byId.set(entry.id, entry);
      entries.push(entry);
      next.push(entry);
    });
    // Dependências que nem existem mais no Modrinth.
    [...missing.keys()].filter((id) => !projects.some((p) => p.id === id)).forEach((id) => {
      (missing.get(id) || []).forEach((parent) => {
        warnings.push({ level: 'warn', text: `${parent.title} declara uma dependência (${id}) que não foi encontrada no Modrinth.` });
      });
    });
    queue = next;
  }
  return entries;
}

/** Aplica conflitos conhecidos, incompatibilidades declaradas e mods com a mesma função. */
export function applyConflicts(entries, warnings) {
  const approved = () => entries.filter((e) => e.status === 'approved');
  const remove = (e, reason) => {
    e.status = 'removed';
    e.removedReason = reason;
  };
  // Incompatibilidades declaradas pelos autores.
  for (const e of approved()) {
    for (const d of e.version?.dependencies || []) {
      if (d.type !== 'incompatible' || !d.projectId) continue;
      const other = entries.find((x) => x.id === d.projectId && x.status === 'approved');
      if (other && e.status === 'approved') {
        const loser = entries.indexOf(other) > entries.indexOf(e) ? other : e;
        const winner = loser === other ? e : other;
        remove(loser, `Conflito: o autor de ${e.title} marcou ${other.title} como incompatível.`);
        warnings.push({ level: 'warn', text: `${loser.title} foi removido: incompatível com ${winner.title} (informado pelo autor).` });
      }
    }
  }
  // Conflitos conhecidos.
  for (const c of HARD_CONFLICTS) {
    const a = entries.find((e) => e.slug === c.a && e.status === 'approved');
    const b = entries.find((e) => e.slug === c.b && e.status === 'approved');
    if (a && b) {
      const loser = entries.indexOf(b) > entries.indexOf(a) ? b : a;
      if (c.soft) {
        warnings.push({ level: 'info', text: `Atenção: ${c.reason}` });
        continue;
      }
      remove(loser, `Conflito: ${c.reason}`);
      warnings.push({ level: 'warn', text: `${loser.title} foi removido. ${c.reason}` });
    }
  }
  // Mesma função (ex.: dois minimapas).
  for (const g of FUNCTION_GROUPS) {
    const inGroup = approved().filter((e) => g.slugs.includes(e.slug));
    inGroup.slice(1).forEach((e) => {
      remove(e, `Função repetida: o pack já tem ${inGroup[0].title} como ${g.name}.`);
      warnings.push({ level: 'info', text: `${e.title} foi desmarcado: já existe ${inGroup[0].title} (${g.name}). Você pode reativar se quiser.` });
    });
  }
  return entries;
}

/** Desmarca dependências automáticas que ninguém mais usa. */
export function pruneOrphanDependencies(entries) {
  let changed = true;
  while (changed) {
    changed = false;
    const needed = new Set();
    entries.filter((e) => e.status === 'approved').forEach((e) => (e.version?.dependencies || []).forEach((d) => {
      if (d.type === 'required' && d.projectId) needed.add(d.projectId);
    }));
    entries.forEach((e) => {
      if (e.auto === 'dependency' && e.status === 'approved' && !needed.has(e.id)) {
        e.status = 'removed';
        e.removedReason = 'Dependência que não é mais necessária.';
        changed = true;
      }
    });
  }
  return entries;
}

/**
 * Problemas do plano atual (depois de o usuário remover/trocar itens).
 * @returns {{level:'warn'|'danger', text:string}[]}
 */
export function checkIntegrity(plan) {
  const issues = [];
  const entries = plan.mods || [];
  const byId = new Map(entries.map((e) => [e.id, e]));
  entries.filter((e) => e.status === 'approved').forEach((e) => {
    (e.version?.dependencies || []).forEach((d) => {
      if (d.type !== 'required' || !d.projectId) return;
      const dep = byId.get(d.projectId);
      if (!dep) issues.push({ level: 'danger', text: `${e.title} precisa de uma dependência que não está no pack. Clique em "Revalidar".` });
      else if (dep.status !== 'approved') issues.push({ level: 'danger', text: `${e.title} precisa de ${dep.title}, que está removido.` });
    });
    (e.version?.dependencies || []).forEach((d) => {
      if (d.type !== 'incompatible') return;
      const other = byId.get(d.projectId);
      if (other && other.status === 'approved') issues.push({ level: 'danger', text: `${e.title} é incompatível com ${other.title}.` });
    });
  });
  HARD_CONFLICTS.filter((c) => !c.soft).forEach((c) => {
    const a = entries.find((e) => e.slug === c.a && e.status === 'approved');
    const b = entries.find((e) => e.slug === c.b && e.status === 'approved');
    if (a && b) issues.push({ level: 'danger', text: `${a.title} + ${b.title}: ${c.reason}` });
  });
  return issues;
}

/** Revalida o plano inteiro (usado pelo botão "Revalidar" e depois de trocar mods). */
export async function revalidatePlan(plan, input) {
  const warnings = [];
  if (input.edition === 'java') {
    await resolveDependencies(plan.mods, input, warnings);
    applyConflicts(plan.mods, warnings);
    pruneOrphanDependencies(plan.mods);
  }
  return warnings;
}

/* ------------------------------------------------------------------ */
/* Prompt e esquema da IA                                              */
/* ------------------------------------------------------------------ */

const S = (extra = {}) => ({ type: 'string', ...extra });
const I = { type: 'integer' };
const N = { type: 'number' };
const B = { type: 'boolean' };
const obj = (props) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
const arr = (items) => ({ type: 'array', items });

export const PLAN_SCHEMA = obj({
  pack_name: S(),
  summary: S(),
  target_mod_count: I,
  lightweight: B,
  wants_shaders: B,
  mods: arr(obj({
    slug: S(),
    search: S(),
    kind: S({ enum: ['mod', 'resourcepack', 'shader'] }),
    reason: S(),
    priority: S({ enum: ['core', 'recommended', 'optional'] }),
  })),
  custom: obj({
    items: arr(obj({
      id: S(), name: S(),
      kind: S({ enum: ['material', 'food', 'weapon', 'tool', 'magic', 'armor'] }),
      style: S({ enum: ITEM_STYLES }),
      color: S(), secondary_color: S(), description: S(),
      nutrition: I, damage: I, durability: I,
      ability: S({ enum: Object.keys(ABILITIES) }),
      glint: B,
    })),
    blocks: arr(obj({
      id: S(), name: S(), style: S({ enum: BLOCK_STYLES }), color: S(), secondary_color: S(),
      hardness: N, light: I, drops_item: S(),
    })),
    mobs: arr(obj({
      id: S(), name: S(), model: S({ enum: MOB_MODELS }),
      behavior: S({ enum: ['hostile', 'neutral', 'passive'] }),
      health: I, damage: I, speed: N, color: S(), secondary_color: S(), flying: B,
      size: S({ enum: ['small', 'medium', 'large'] }),
      spawn: S({ enum: ['overworld', 'nether', 'end', 'caves', 'none'] }),
      drops: arr(obj({ item: S(), min: I, max: I })),
      java_base: S(),
    })),
    recipes: arr(obj({
      result: S(), count: I, type: S({ enum: ['shaped', 'shapeless', 'smelting'] }),
      pattern: arr(S()), key: arr(obj({ symbol: S(), item: S() })), ingredients: arr(S()), input: S(),
    })),
    welcome_message: S(),
    starter_kit: arr(S()),
  }),
  notes: arr(S()),
});

function systemPrompt(input) {
  const java = input.edition === 'java';
  return `Você é o planejador do ForjaPack, um site brasileiro que monta ${java ? 'modpacks para Minecraft Java' : 'addonpacks para Minecraft Bedrock/PE'}.
Leia a descrição do usuário e devolva SOMENTE o JSON pedido. Todos os textos para o jogador em português do Brasil.

REGRAS GERAIS
- Respeite o que o usuário pediu: tema, estilo, quantidade de mods, se deve ser leve para celular/PC fraco.
- "summary": 1 a 3 frases explicando o pack.
- "notes": dicas curtas para o jogador (ex.: "ative Experimentos se..."), pode ser vazio.

${java ? `MODS (Java ${input.version}, loader ${LOADER_NAMES[input.loader]})
- Sugira mods que EXISTEM no Modrinth para essa versão e esse loader. Em "slug" use o slug exato do Modrinth quando tiver certeza (ex.: "sodium", "jei", "create", "farmers-delight"); senão deixe "" e use "search".
- "search": termos curtos EM INGLÊS para achar o mod no Modrinth se o slug falhar (ex.: "dragon mounts").
- "kind": "mod", "resourcepack" ou "shader". Shaders exigem Iris (Fabric/NeoForge) ou Oculus (Forge) como mod.
- Não liste bibliotecas/dependências (Fabric API, Architectury, GeckoLib…): o site adiciona sozinho.
- Inclua otimização (ex.: Sodium/Embeddium, FerriteCore, ModernFix) e qualidade de vida (JEI, Jade, AppleSkin, minimapa) quando fizer sentido.
- Evite mods com a mesma função (dois minimapas, JEI + REI) e combinações conhecidas por conflitar.
- "target_mod_count": quantos mods o usuário quer (padrão 25; leve 15). A lista "mods" deve ter mais ou menos esse tamanho.
- "reason": por que esse mod combina com o pedido (1 frase).` : `ADDONS (Bedrock ${input.versionName || input.version})
- O conteúdo principal será CRIADO DO ZERO pelo site (behavior pack + resource pack). Capriche em "custom".
- "mods": termos de busca EM INGLÊS para addons prontos do CurseForge (usados só se o usuário tiver chave). Use "slug": "", "kind": "mod". Máximo 5.
- "target_mod_count": número de addons prontos desejados (0 a 5).`}

CONTEÚDO CRIADO DO ZERO ("custom")
- Crie de 3 a 12 itens, 0 a 6 blocos e 0 a 4 criaturas (${java ? 'no Java criaturas viram variantes de mobs vanilla e blocos só existem no esqueleto de mod, então foque em itens' : 'até 6 criaturas no Bedrock'}). Se o pack for leve, use menos.
- "id": snake_case em ASCII (ex.: "dragon_scale"). "name": nome em português.
- Itens: kind = material|food|weapon|tool|magic|armor. "style" é o desenho da textura 16x16. Cores em "#rrggbb".
  food usa "nutrition" (1-20); weapon/tool usam "damage" e "durability"; magic usa "ability" (${Object.keys(ABILITIES).filter((a) => a !== 'none').join(', ')}). Para os outros, use 0 e "none".
- Blocos: "hardness" 0.5-10, "light" 0-15, "drops_item" = id de item do pack que o bloco solta (ou "" para soltar o próprio bloco).
- Criaturas: model = quadruped|biped|dragon|blob|bird; behavior; health; damage (0 se passivo); speed 0.15-0.4; "drops" com ids de itens do pack ou vanilla ("minecraft:feather"); "java_base" = mob vanilla parecido (ex.: "minecraft:ravager") ou "".
- Receitas: crie uma receita para cada item/bloco. type shaped (pattern de 1-3 linhas com até 3 caracteres, "key" liga cada símbolo a um item), shapeless ("ingredients") ou smelting ("input").
  Ingredientes vanilla devem ser desta lista (com prefixo "minecraft:"): ${VANILLA_ITEM_IDS.join(', ')}. Tags aceitas: "#minecraft:planks", "#minecraft:logs".
  ${java ? 'No Java, ingredientes devem ser SEMPRE vanilla (itens do pack não funcionam como ingrediente em receitas Java).' : 'No Bedrock, itens do pack podem ser ingredientes (use o id do item, sem namespace).'}
- Campos que não se aplicam: string "" , lista [] ou 0.
- "welcome_message": mensagem de boas-vindas curta. "starter_kit": até 3 ids de itens do pack para dar ao jogador no início.`;
}

function userPrompt(input) {
  return `Edição: ${input.edition === 'java' ? 'Java' : 'Bedrock/PE'}
Versão: ${input.versionName || input.version}
${input.edition === 'java' ? `Loader: ${LOADER_NAMES[input.loader]}${input.loaderVersion ? ` ${input.loaderVersion}` : ''}\n` : ''}${input.name ? `Nome desejado: ${input.name}\n` : ''}Descrição do usuário:
"""
${input.description}
"""`;
}

/* ------------------------------------------------------------------ */
/* Plano principal                                                     */
/* ------------------------------------------------------------------ */

/**
 * Cria o plano completo.
 * @param {{edition, version, versionName?, loader?, loaderVersion?, description, name?}} input
 * @param {{onStep?:(id:string, state:'active'|'done'|'error', detail?:string)=>void, signal?:AbortSignal}} opts
 */
export async function createPlan(input, { onStep = () => {}, signal } = {}) {
  const warnings = [];
  const notes = [];
  const useAi = isAiConfigured();

  onStep('read', 'active');
  const analysis = analyzeDescription(input.description);
  onStep('read', 'done', analysis.themes.length ? `Temas: ${analysis.themes.map((t) => t.label).join(', ')}` : 'Tema geral');

  // ---- 1) Plano base: IA ou temas ----
  onStep('think', 'active');
  let ai = null;
  if (useAi) {
    try {
      ai = await generateJson({
        system: systemPrompt(input),
        prompt: userPrompt(input),
        schema: PLAN_SCHEMA,
        signal,
        onProgress: (chars) => onStep('think', 'active', chars ? `${chars} caracteres recebidos…` : 'Pensando…'),
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      warnings.push({ level: 'warn', text: `A IA falhou (${err.message}). Usei o planejador automático.` });
      ai = null;
    }
  }
  const themes = analysis.themes.length ? analysis.themes : [GENERIC_THEME];
  const lightweight = ai ? Boolean(ai.lightweight || analysis.lightweight) : analysis.lightweight;
  const wantsShaders = input.edition === 'java' && (ai ? Boolean(ai.wants_shaders || analysis.wantsShaders) : analysis.wantsShaders);
  const targetCount = ai && Number(ai.target_mod_count) > 0 && !analysis.explicitCount
    ? Math.min(150, Math.max(input.edition === 'java' ? 5 : 0, Math.round(ai.target_mod_count)))
    : analysis.targetCount;
  const name = (input.name || ai?.pack_name || defaultName(input, themes)).slice(0, 60);
  onStep('think', 'done', ai ? 'Plano recebido da IA' : `${themes.map((t) => `${t.emoji} ${t.label}`).join(' · ')}`);

  // ---- 2) Mods / addons prontos ----
  onStep('search', 'active');
  let mods = [];
  if (input.edition === 'java') {
    const requests = ai ? aiRequests(ai, input) : localRequests(input, themes, { lightweight, wantsShaders });
    const essentials = essentialRequests(input, lightweight);
    // A IA escolhe os mods; garantimos só o básico de desempenho se o pack deve ser leve.
    const ordered = ai ? [...requests, ...(lightweight ? essentials.filter((r) => r.auto === 'essential-perf') : [])] : [...essentials, ...requests];
    mods = await resolveModrinthRequests(ordered, input, [], notes, signal);
    // Completa com buscas por tema até chegar perto da quantidade pedida.
    if (!ai || mods.length < Math.min(targetCount, 8)) {
      const fill = await fillFromSearch(input, themes, mods, targetCount, signal);
      mods.push(...fill);
    }
    if (mods.length > targetCount && !ai) {
      // Corta excesso começando pelos opcionais.
      const keep = mods.filter((m) => m.priority === 'core');
      const rest = mods.filter((m) => m.priority !== 'core');
      mods = [...keep, ...rest.slice(0, Math.max(0, targetCount - keep.length))];
    }
  } else if (hasCurseForge()) {
    mods = await bedrockAddons(input, ai, themes, notes, { lightweight, targetCount });
    if (mods.length < 3) notes.push('Poucos addons do CurseForge têm arquivo para esta versão. Na aba "Addons prontos", use os botões do MCPEDL para achar mais e cole o link no pack.');
  } else {
    notes.push('Sem a chave do CurseForge, o ForjaPack não busca addons prontos sozinho. Na aba "Addons prontos", use os botões do MCPEDL (ou qualquer site) para achar addons e toque em "Colar link" para pô-los no pack.');
  }
  onStep('search', 'done', input.edition === 'java' ? `${mods.length} mods escolhidos` : `${mods.length} addons prontos`);

  // ---- 3) Conteúdo criado do zero ----
  // (feito antes das dependências para decidir se precisamos do Global Packs)
  const rawCustom = ai ? ai.custom : mergeThemeCustom(themes, input, lightweight);
  const { custom, warnings: customWarnings } = sanitizeCustom(rawCustom, { edition: input.edition, version: input.version, lightweight });
  customWarnings.slice(0, 6).forEach((t) => warnings.push({ level: 'info', text: t }));
  if (!custom.welcome_message) custom.welcome_message = `Bem-vindo ao ${name}! Divirta-se.`;
  if (!custom.starter_kit.length) {
    const starter = custom.items.find((i) => i.kind === 'magic') || custom.items.find((i) => i.kind === 'weapon') || custom.items[0];
    if (starter) custom.starter_kit = [starter.id];
  }

  // ---- 4) Dependências ----
  onStep('deps', 'active');
  if (input.edition === 'java') {
    const hasCustom = custom.items.length || custom.mobs.length;
    if (hasCustom && !mods.some((m) => m.slug === 'globalpacks')) {
      const gp = await resolveModrinthRequests([{ slug: 'globalpacks', reason: ESSENTIAL_REASONS.globalpacks, priority: 'core', auto: 'loader' }], input, mods, [], signal);
      if (gp.length) mods.push(...gp);
      else notes.push('O mod Global Packs não existe para esta versão: o datapack criado precisa ser adicionado ao mundo manualmente (veja o LEIA-ME).');
    }
    await resolveDependencies(mods, input, warnings);
  }
  onStep('deps', 'done', `${mods.filter((m) => m.auto === 'dependency').length} dependências adicionadas`);

  // ---- 5) Conflitos e licenças ----
  onStep('check', 'active');
  if (input.edition === 'java') {
    applyConflicts(mods, warnings);
    pruneOrphanDependencies(mods);
  }
  const notRedistributable = mods.filter((m) => m.status === 'approved' && !m.license.redistributable);
  if (notRedistributable.length) {
    warnings.push({
      level: 'info',
      text: `${notRedistributable.length} ${input.edition === 'java' ? 'mods' : 'addons'} não permitem redistribuição (${notRedistributable.slice(0, 4).map((m) => m.title).join(', ')}${notRedistributable.length > 4 ? '…' : ''}). No .mrpack todos entram como link oficial; no .zip do CurseForge e no perfil de launcher esses entram só como link no manifesto/LEIA-ME.`,
    });
  }
  onStep('check', 'done', `${notRedistributable.length} só como link`);

  // ---- 6) Conteúdo: resumo ----
  onStep('custom', 'active');
  if (input.edition === 'java' && custom.blocks.length) {
    notes.push(`No Java, blocos novos (${custom.blocks.map((b) => b.name).join(', ')}) precisam de um mod: eles vão no esqueleto de mod (código-fonte para compilar).`);
  }
  if (input.edition === 'bedrock' && custom.mobs.length) {
    notes.push('As criaturas novas aparecem sozinhas no mundo e também têm ovo no inventário criativo.');
  }
  (ai?.notes || []).forEach((n) => notes.push(String(n).slice(0, 240)));
  const totalCustom = custom.items.length + custom.blocks.length + custom.mobs.length;
  onStep('custom', 'done', `${totalCustom} criações + ${custom.recipes.length} receitas`);

  const summary = ai?.summary?.trim() || localSummary(input, themes, mods, custom, lightweight);
  return {
    name,
    summary,
    source: ai ? 'ia' : 'local',
    aiModel: ai ? currentModel() : null,
    themes: themes.map((t) => t.id),
    searches: searchTermsFor(themes, ai, 8),
    lightweight,
    wantsShaders,
    targetCount,
    mods,
    custom,
    warnings,
    notes: [...new Set(notes)],
    namespace: makeNamespace(name),
    createdAt: new Date().toISOString(),
  };
}

function defaultName(input, themes) {
  const labels = themes.slice(0, 2).map((t) => t.label);
  return `${input.edition === 'java' ? 'Modpack' : 'Addon'} ${labels.join(' & ')}`;
}

function localSummary(input, themes, mods, custom, lightweight) {
  const approved = mods.filter((m) => m.status === 'approved').length;
  const parts = [];
  parts.push(`Pack para Minecraft ${input.edition === 'java' ? `Java ${input.version} (${LOADER_NAMES[input.loader]})` : `Bedrock ${input.versionName || input.version}`} com tema ${themes.map((t) => t.label.toLowerCase()).join(', ')}.`);
  if (lightweight) parts.push('Pensado para rodar leve.');
  if (input.edition === 'java') parts.push(`${approved} mods escolhidos no Modrinth`);
  else parts.push(approved ? `${approved} addons prontos do CurseForge` : 'Addons de outros sites (como o MCPEDL) podem ser colados na aba "Addons prontos"');
  parts.push(`O ForjaPack cria do zero ${custom.items.length} itens, ${custom.blocks.length} blocos e ${custom.mobs.length} criaturas.`);
  parts[parts.length - 2] += '.';
  return parts.join(' ');
}

/** Pedidos de mod vindos da IA. */
function aiRequests(ai, input) {
  return (ai.mods || []).slice(0, 150).map((m) => ({
    slug: String(m.slug || '').trim(),
    search: String(m.search || '').trim(),
    kind: ['mod', 'resourcepack', 'shader'].includes(m.kind) ? m.kind : 'mod',
    reason: String(m.reason || '').slice(0, 300),
    priority: ['core', 'recommended', 'optional'].includes(m.priority) ? m.priority : 'recommended',
  })).filter((r) => r.slug || r.search)
    // Iris/Oculus: troca pelo carregador certo do loader.
    .map((r) => {
      if (r.slug === 'iris' && input.loader === 'forge') return { ...r, slug: 'oculus' };
      if (r.slug === 'oculus' && input.loader !== 'forge') return { ...r, slug: 'iris' };
      return r;
    });
}

/** Desempenho + qualidade de vida. */
function essentialRequests(input, lightweight) {
  const perf = PERFORMANCE_MODS[input.loader] || [];
  const perfList = lightweight ? perf : perf.slice(0, 3);
  const reqs = perfList.map((slug) => ({
    slug,
    priority: 'core',
    auto: 'essential-perf',
    reason: lightweight
      ? 'Otimização: você pediu um pack leve — aumenta o FPS e reduz o uso de memória.'
      : 'Otimização básica para o pack rodar liso.',
  }));
  const qol = [...ESSENTIAL_MODS, ...(input.loader === 'fabric' ? FABRIC_EXTRAS : [])];
  qol.forEach((slug) => reqs.push({ slug, priority: 'core', auto: 'essential', reason: ESSENTIAL_REASONS[slug] || 'Qualidade de vida.' }));
  return reqs;
}

/** Pedidos de mod do planejador automático (por tema). */
function localRequests(input, themes, { wantsShaders, lightweight }) {
  const reqs = [];
  themes.forEach((t) => t.slugs.forEach((slug) => reqs.push({ slug, priority: 'recommended', reason: `${t.emoji} Tema ${t.label}.` })));
  if (wantsShaders) {
    const setup = SHADER_SETUP[input.loader];
    if (setup) {
      reqs.push({ slug: setup.loaderMod, priority: 'core', reason: 'Necessário para usar shaders.' });
      reqs.push({ slug: lightweight ? setup.light : setup.pack, kind: 'shader', priority: 'recommended', reason: lightweight ? 'Shader leve e bonito (bom para PC fraco).' : 'Shader bonito com sombras e água realista.' });
    }
  }
  return reqs;
}

/** Completa a lista com buscas no Modrinth por tema (revezando os temas). */
async function fillFromSearch(input, themes, current, targetCount, signal) {
  const remaining = targetCount - current.length;
  if (remaining <= 0) return [];
  const ctx = ctxOf(input);
  const have = new Set(current.map((m) => m.id));
  const pools = await mapLimit(themes.slice(0, 5), 3, async (t) => {
    const lists = [];
    for (const q of t.queries.slice(0, 2)) {
      const r = await searchProjects({ query: q, ...ctx, projectType: 'mod', limit: 15, signal }).catch(() => ({ hits: [] }));
      lists.push(...r.hits);
    }
    for (const c of t.categories.slice(0, 1)) {
      const r = await searchProjects({ query: '', ...ctx, projectType: 'mod', categories: [c], index: 'downloads', limit: 15, signal }).catch(() => ({ hits: [] }));
      lists.push(...r.hits);
    }
    return { theme: t, hits: lists.filter((h) => !h.categories.includes('library')) };
  });
  const picked = [];
  let round = 0;
  while (picked.length < remaining && round < 20) {
    let progressed = false;
    for (const pool of pools) {
      if (!pool || pool.__error) continue;
      const next = pool.hits.find((h) => !have.has(h.id));
      if (!next) continue;
      have.add(next.id);
      picked.push({ project: next, theme: pool.theme });
      progressed = true;
      if (picked.length >= remaining) break;
    }
    if (!progressed) break;
    round += 1;
  }
  const resolved = await mapLimit(picked, 6, async ({ project, theme }) => {
    const v = await getCompatibleVersion(project.id, { ...ctx, projectType: project.projectType }).catch(() => null);
    if (!v || !v.file) return null;
    return makeEntry(project, v, { reason: `${theme.emoji} Tema ${theme.label}: ${project.description}`, priority: 'optional' });
  });
  return resolved.filter((e) => e && !e.__error);
}

/**
 * Termos de busca do pack (em inglês, como os sites de addons usam), revezando entre os temas:
 * 1º termo de cada tema, depois o 2º… Os da IA vêm primeiro.
 */
export function searchTermsFor(themes, ai, max = 8) {
  const fromAi = ai ? (ai.mods || []).map((m) => String(m.search || m.slug || '').trim()).filter(Boolean) : [];
  const lists = themes.slice(0, 4).map((t) => t.queries || []);
  const fromThemes = [];
  for (let i = 0; i < 3; i++) lists.forEach((q) => { if (q[i]) fromThemes.push(q[i]); });
  const seen = new Set();
  return [...fromAi, ...fromThemes].filter((q) => {
    const k = q.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, max);
}

/**
 * Addons prontos do Bedrock (CurseForge): várias buscas e vários resultados por busca,
 * até chegar à quantidade do pack (leve: 6, normal: 12). Só entra addon com arquivo
 * compatível com a versão escolhida.
 */
async function bedrockAddons(input, ai, themes, notes, { lightweight, targetCount }) {
  const goal = Math.max(3, Math.min(lightweight ? 6 : 12, targetCount || 12));
  const queries = searchTermsFor(themes, ai, 10);
  const perQuery = Math.max(2, Math.ceil(goal / Math.max(1, queries.length)) + 1);
  const out = [];
  const have = new Set();
  for (const q of queries) {
    if (out.length >= goal) break;
    let hits;
    try {
      hits = (await searchCurseForge({ query: q, edition: 'bedrock', version: input.version, limit: 12 })).hits;
    } catch (err) {
      notes.push(`CurseForge: ${err.message}`);
      break;
    }
    const fresh = hits.filter((h) => !have.has(h.id)).slice(0, perQuery + 2);
    fresh.forEach((h) => have.add(h.id));
    const resolved = await mapLimit(fresh, 4, async (hit) => {
      const file = await getCompatibleFile(hit.cfId, { edition: 'bedrock', version: input.version }).catch(() => null);
      return file ? makeEntry(hit, file, { reason: `Addon pronto encontrado na busca "${q}". ${hit.description}`, priority: 'optional' }) : null;
    });
    resolved.filter((e) => e && !e.__error).slice(0, perQuery).forEach((e) => {
      if (out.length < goal) out.push(e);
    });
  }
  return out;
}

/**
 * Junta o conteúdo dos temas (sem repetir) para o planejador automático.
 * O que a descrição cita pelo nome (ex.: "pão de queijo", "capivara") entra primeiro;
 * em packs leves o resto é cortado para não pesar.
 */
function mergeThemeCustom(themes, input, lightweight) {
  const text = ` ${normalizeText(input.description).replace(/[^a-z0-9 ]+/g, ' ')} `;
  const words = (s) => normalizeText(s).replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((w) => w.length > 3);
  // Citado = o nome inteiro aparece, ou uma palavra marcante do nome (ex.: "varinha", "tucano").
  const score = (x) => {
    const name = ` ${normalizeText(x.name).replace(/[^a-z0-9 ]+/g, ' ')} `;
    if (text.includes(name)) return 3;
    return words(x.name).some((w) => text.includes(` ${w} `) || text.includes(` ${w}s `)) ? 1 : 0;
  };
  const list = themes.slice(0, 4);
  const pickFrom = (key, cap) => {
    const seen = new Set();
    const all = [];
    // Revezando entre os temas, para não pegar tudo de um só.
    const maxLen = Math.max(0, ...list.map((t) => t.custom[key].length));
    for (let i = 0; i < maxLen; i += 1) {
      list.forEach((t, ti) => {
        const x = t.custom[key][i];
        if (x && !seen.has(x.id)) { seen.add(x.id); all.push({ x, s: score(x), order: all.length, ti }); }
      });
    }
    all.sort((a, b) => b.s - a.s || a.order - b.order);
    return all.slice(0, cap).map((e) => ({ ...e.x }));
  };
  const caps = lightweight ? { items: 8, blocks: 3, mobs: 2 } : { items: 20, blocks: 10, mobs: 6 };
  const out = {
    items: pickFrom('items', caps.items),
    blocks: pickFrom('blocks', caps.blocks),
    mobs: pickFrom('mobs', caps.mobs),
    recipes: [],
    welcome_message: '',
    starter_kit: [],
  };
  if (!out.items.length && !out.blocks.length && !out.mobs.length) {
    out.items.push(...GENERIC_THEME.custom.items.map((x) => ({ ...x })));
    out.blocks.push(...GENERIC_THEME.custom.blocks.map((x) => ({ ...x })));
  }
  // Receitas só do que entrou no pack (e itens que as criaturas soltam também entram).
  const have = new Set([...out.items, ...out.blocks].map((x) => x.id));
  const allThemes = [...list, GENERIC_THEME];
  const dropped = [...out.mobs.flatMap((m) => (m.drops || []).map((d) => d.item)), ...out.blocks.map((b) => b.drops_item)];
  dropped.forEach((id) => {
    if (!id || have.has(id) || String(id).startsWith('minecraft:')) return;
    const src = allThemes.flatMap((t) => t.custom.items).find((i) => i.id === id);
    if (src) { out.items.push({ ...src }); have.add(src.id); }
  });
  allThemes.forEach((t) => t.custom.recipes.forEach((r) => {
    if (!have.has(r.result) || out.recipes.some((x) => x.result === r.result && x.type === r.type)) return;
    const keyRefs = Array.isArray(r.key) ? r.key.map((k) => k.item) : Object.values(r.key || {});
    const refs = r.type === 'shaped' ? keyRefs : r.type === 'shapeless' ? (r.ingredients || []) : [r.input];
    if (refs.every((ref) => String(ref).startsWith('minecraft:') || String(ref).startsWith('#') || have.has(ref))) out.recipes.push({ ...r });
  }));
  // No Java, receitas só para Bedrock não entram.
  if (input.edition === 'java') out.recipes = out.recipes.filter((r) => !r.bedrockOnly);
  return out;
}

/* ------------------------------------------------------------------ */
/* Adicionar / trocar mods pela interface                              */
/* ------------------------------------------------------------------ */

/**
 * Adiciona um projeto escolhido pelo usuário (Biblioteca ou botão Trocar).
 * Resolve o arquivo compatível e as dependências. Lança erro se não houver versão compatível.
 */
export async function addProjectToPlan(plan, project, input, { reason = 'Adicionado por você.', replaceKey = null } = {}) {
  if (plan.mods.some((m) => m.id === project.id && m.status === 'approved' && m.key !== replaceKey)) {
    throw new Error(`${project.title} já está no pack.`);
  }
  let version;
  if (project.source === 'curseforge') {
    version = await getCompatibleFile(project.cfId || project.id, { edition: input.edition, version: input.version, loader: input.loader });
  } else {
    version = await getCompatibleVersion(project.id, { version: input.version, loader: input.loader, projectType: project.projectType });
  }
  if (!version || !version.file) {
    throw new Error(`${project.title} não tem versão para ${input.version}${input.edition === 'java' ? ` + ${LOADER_NAMES[input.loader]}` : ''}.`);
  }
  const entry = makeEntry(project, version, { reason, priority: 'recommended', auto: null });
  const existingIdx = plan.mods.findIndex((m) => m.id === project.id);
  if (replaceKey) {
    const idx = plan.mods.findIndex((m) => m.key === replaceKey);
    if (idx >= 0) plan.mods.splice(idx, 1, entry);
    else plan.mods.push(entry);
    if (existingIdx >= 0 && plan.mods[existingIdx] !== entry && plan.mods[existingIdx]?.id === project.id) plan.mods.splice(existingIdx, 1);
  } else if (existingIdx >= 0) {
    plan.mods.splice(existingIdx, 1, entry);
  } else {
    plan.mods.push(entry);
  }
  const warnings = await revalidatePlan(plan, input);
  return { entry, warnings };
}

/** Projetos do CurseForge por id (para mods que vierem do CurseForge no Java). */
export { getCurseForgeMods };
