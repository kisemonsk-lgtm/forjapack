/**
 * Gerador Java: datapack + resource pack do conteúdo criado do zero.
 *
 * O Java não aceita itens/criaturas novos sem mod, então o ForjaPack usa as técnicas
 * oficiais de datapack:
 *  - itens novos = item vanilla com nome, modelo/textura próprios e dados (componentes ou NBT);
 *  - itens mágicos = "cenoura no palito" com habilidade detectada por placar;
 *  - criaturas novas = variantes de criaturas vanilla (nome, vida, dano, tamanho, drops),
 *    que aparecem sozinhas convertendo parte das criaturas daquele tipo.
 *
 * Os formatos mudam muito entre versões; `javaFlags` concentra essas diferenças.
 */
import { compareVersions } from '../data/bedrock-data.js';
import { JAVA_BASE_ITEM, javaBaseMob } from '../data/vanilla.js';
import { ABILITIES } from '../data/themes.js';
import { hashString } from './png.js';
import { ABILITY_COOLDOWN, recipeText } from './bedrock-script.js';
import { SIZE_SCALE } from './models.js';

const json = (obj) => `${JSON.stringify(obj, null, 2)}\n`;

/** Diferenças de formato por versão do Java. */
export function javaFlags(version) {
  const v = String(version || '');
  const ge = (x) => compareVersions(v, x) >= 0;
  return {
    datapack: ge('1.13'),
    customModelData: ge('1.14'),
    predicates: ge('1.15'),
    attributeCmd: ge('1.16'),
    attrCamel: !ge('1.16'),
    allay: ge('1.19'),
    trims: ge('1.19.4'),
    recipeCrafted: ge('1.20'),
    components: ge('1.20.5'),
    scaleAttr: ge('1.20.5'),
    singular: ge('1.21'),
    attrId: ge('1.21'),
    stringIngredients: ge('1.21.2'),
    noGenericPrefix: ge('1.21.2'),
    itemModel: ge('1.21.4'),
    textObjects: ge('1.21.5'),
    attrList: ge('1.21.5'),
    newMcmeta: ge('1.21.9'),
  };
}

/** Pastas do datapack (no 1.21 os nomes ficaram no singular). */
function folders(f) {
  return f.singular
    ? { fn: 'function', loot: 'loot_table', recipe: 'recipe', adv: 'advancement', pred: 'predicate', fnTag: 'tags/function' }
    : { fn: 'functions', loot: 'loot_tables', recipe: 'recipes', adv: 'advancements', pred: 'predicates', fnTag: 'tags/functions' };
}

function attrName(f, name) {
  if (f.attrCamel) return { max_health: 'generic.maxHealth', attack_damage: 'generic.attackDamage', movement_speed: 'generic.movementSpeed', attack_speed: 'generic.attackSpeed', scale: 'generic.scale' }[name];
  return f.noGenericPrefix ? `minecraft:${name}` : `minecraft:generic.${name}`;
}

/** Texto seguro dentro de comandos (sem aspas e barras que quebrariam o SNBT). */
const cmdText = (s) => String(s || '').replace(/["'\\\n\r§]/g, '').trim();

/** Quebra a descrição em linhas curtas para a "lore" do item. */
function loreLines(text, max = 38, maxLines = 3) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  words.forEach((w) => {
    if ((`${cur} ${w}`).trim().length > max) { if (cur) lines.push(cur); cur = w; } else cur = `${cur} ${w}`.trim();
  });
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

const KIND_COLOR = { material: 'white', food: 'gold', weapon: 'aqua', tool: 'aqua', magic: 'light_purple', armor: 'aqua' };
const VANILLA_PARENT = {
  'minecraft:paper': 'minecraft:item/generated',
  'minecraft:bread': 'minecraft:item/generated',
  'minecraft:book': 'minecraft:item/generated',
  'minecraft:iron_chestplate': 'minecraft:item/generated',
  'minecraft:iron_sword': 'minecraft:item/handheld',
  'minecraft:iron_pickaxe': 'minecraft:item/handheld',
  'minecraft:carrot_on_a_stick': 'minecraft:item/handheld_rod',
};
const TRIMS = [['quartz', 0.1], ['iron_darker', 0.2], ['netherite', 0.3], ['redstone', 0.4], ['copper', 0.5], ['gold', 0.6], ['emerald', 0.7], ['diamond', 0.8], ['lapis', 0.9], ['amethyst', 1.0]];

/**
 * Criatura vanilla usada como base no Java.
 * Se a criatura deve aparecer sozinha, a base precisa nascer naturalmente naquela dimensão
 * (o pack converte parte dessas criaturas). Se for só por comando, usa a mais parecida.
 */
export function javaBaseFor(mob, f) {
  if (mob.java_base && /^minecraft:[a-z_]+$/.test(mob.java_base)) return mob.java_base;
  const hostile = mob.behavior === 'hostile';
  const neutral = mob.behavior === 'neutral';
  let base;
  if (mob.spawn === 'none') {
    base = javaBaseMob(mob);
  } else if (mob.spawn === 'nether') {
    if (mob.flying) base = hostile ? 'minecraft:ghast' : 'minecraft:blaze';
    else if (mob.model === 'blob') base = 'minecraft:magma_cube';
    else if (mob.model === 'biped') base = hostile ? 'minecraft:wither_skeleton' : 'minecraft:zombified_piglin';
    else base = mob.behavior === 'passive' ? 'minecraft:strider' : 'minecraft:hoglin';
  } else if (mob.spawn === 'end') {
    base = mob.size === 'small' ? 'minecraft:endermite' : 'minecraft:enderman';
  } else if (mob.flying || mob.model === 'bird') {
    if (hostile) base = 'minecraft:phantom';
    else base = mob.spawn === 'caves' ? 'minecraft:bat' : 'minecraft:chicken';
  } else if (mob.model === 'blob') {
    base = hostile || neutral ? 'minecraft:slime' : 'minecraft:rabbit';
  } else if (mob.model === 'biped') {
    if (hostile) base = mob.spawn === 'caves' ? 'minecraft:skeleton' : 'minecraft:zombie';
    else base = neutral ? 'minecraft:enderman' : 'minecraft:villager';
  } else {
    // quadrúpedes e dragões
    if (hostile) base = 'minecraft:spider';
    else if (neutral) base = 'minecraft:wolf';
    else if (mob.size === 'small') base = 'minecraft:rabbit';
    else if (mob.size === 'large' || mob.model === 'dragon') base = 'minecraft:horse';
    else base = 'minecraft:cow';
  }
  if (base === 'minecraft:allay' && !f.allay) base = 'minecraft:bat';
  if (base === 'minecraft:zombified_piglin' && !f.attributeCmd) base = 'minecraft:zombie_pigman';
  return base;
}

/**
 * @returns {{datapack:object, resourcepack:object, warnings:string[], commands:string[], enabled:boolean}}
 */
export function generateJava({ pack, custom, assets, version, ns, packFormat }) {
  const f = javaFlags(version);
  const dir = folders(f);
  const warnings = [];
  const commands = [];
  const datapack = {};
  const resourcepack = {};
  const name = pack.name || 'Meu Modpack';

  const items = assets.items;
  const mobs = f.attributeCmd ? assets.mobs : [];
  if (!f.datapack || !f.customModelData) {
    if (items.length || assets.mobs.length) warnings.push(`Datapacks com itens próprios só existem a partir do Java 1.14. Na ${version} o pack leva só os mods.`);
    return { datapack, resourcepack, warnings, commands, enabled: false };
  }
  if (!f.attributeCmd && assets.mobs.length) warnings.push(`Criaturas novas no datapack precisam do Java 1.16 ou mais novo; na ${version} elas ficaram de fora.`);
  if (!items.length && !mobs.length && !custom.recipes.some((r) => !r.removed && !r.bedrockOnly)) {
    return { datapack, resourcepack, warnings, commands, enabled: false };
  }

  const fk = `fp${hashString(ns).toString(36).slice(0, 5)}`; // prefixo curto para placares e tags
  const obj = { use: `${fk}u`, cd: `${fk}c`, tmp: `${fk}k` };
  const tag = { joined: `${fk}_j`, checked: `${fk}_m`, variant: `${fk}_v`, fresh: `${fk}_n`, ball: `${fk}_f`, dir: `${fk}_d` };
  const fnPath = (p) => `data/${ns}/${dir.fn}/${p}.mcfunction`;
  const fnId = (p) => `${ns}:${p}`;

  /* --------------------------- pack.mcmeta ---------------------------- */
  const mcmeta = (fmt, desc) => {
    const packObj = { pack_format: fmt[0], description: desc };
    if (f.newMcmeta) {
      packObj.min_format = [fmt[0], fmt[1]];
      packObj.max_format = [fmt[0], fmt[1]];
    }
    return json({ pack: packObj });
  };
  datapack['pack.mcmeta'] = mcmeta(packFormat.data, `${name} — conteúdo criado pelo ForjaPack (Java ${version})`);
  resourcepack['pack.mcmeta'] = mcmeta(packFormat.resource, `${name} — texturas do ForjaPack (Java ${version})`);
  datapack['pack.png'] = assets.icon.toPNG();
  resourcepack['pack.png'] = assets.icon.toPNG();

  /* ------------------------------ itens ------------------------------- */
  const cmdBase = 1000000 + (hashString(ns) % 9000) * 100;
  const itemSpec = new Map();
  items.forEach(({ item, texture }, index) => {
    const base = JAVA_BASE_ITEM[item.kind] || 'minecraft:paper';
    const spec = { item, base, cmd: cmdBase + index + 1, key: `${ns}:${item.id}` };
    itemSpec.set(item.id, spec);
    resourcepack[`assets/${ns}/textures/item/${item.id}.png`] = texture.toPNG();
    const handheld = ['weapon', 'tool', 'magic'].includes(item.kind);
    resourcepack[`assets/${ns}/models/item/${item.id}.json`] = json({
      parent: handheld ? 'minecraft:item/handheld' : 'minecraft:item/generated',
      textures: { layer0: `${ns}:item/${item.id}` },
    });
    if (f.itemModel) {
      resourcepack[`assets/${ns}/items/${item.id}.json`] = json({ model: { type: 'minecraft:model', model: `${ns}:item/${item.id}` } });
    }
    datapack[`data/${ns}/${dir.loot}/items/${item.id}.json`] = json({
      pools: [{ rolls: 1, entries: [itemEntry(spec, f, ns)] }],
    });
    datapack[fnPath(`give/${item.id}`)] = `# Dá o item "${cmdText(item.name)}" para quem executar\nloot give @s loot ${ns}:items/${item.id}\n`;
    commands.push(`/function ${fnId(`give/${item.id}`)}  → ${item.name}`);
  });
  if (items.length) {
    datapack[fnPath('give/todos')] = `# Dá todos os itens do pack\n${items.map(({ item }) => `loot give @s loot ${ns}:items/${item.id}`).join('\n')}\n`;
    commands.unshift(`/function ${fnId('give/todos')}  → todos os itens`);
  }

  // Versões antigas: o modelo do item vanilla recebe "overrides" por custom_model_data.
  if (!f.itemModel && items.length) {
    const byBase = {};
    itemSpec.forEach((spec) => { (byBase[spec.base] = byBase[spec.base] || []).push(spec); });
    Object.entries(byBase).forEach(([base, specs]) => {
      const id = base.replace('minecraft:', '');
      const overrides = [];
      if (base === 'minecraft:iron_chestplate' && f.trims) {
        TRIMS.forEach(([mat, val]) => overrides.push({ predicate: { trim_type: val }, model: `minecraft:item/iron_chestplate_${mat}_trim` }));
      }
      specs.sort((a, b) => a.cmd - b.cmd).forEach((s) => overrides.push({ predicate: { custom_model_data: s.cmd }, model: `${ns}:item/${s.item.id}` }));
      resourcepack[`assets/minecraft/models/item/${id}.json`] = json({
        parent: VANILLA_PARENT[base] || 'minecraft:item/generated',
        textures: { layer0: `minecraft:item/${id}` },
        overrides,
      });
    });
  }

  /* --------------------------- itens mágicos --------------------------- */
  const magic = items.filter(({ item }) => item.kind === 'magic' && item.ability !== 'none');
  if (magic.length) {
    const lines = [`# Executado quando o jogador usa uma "cenoura no palito" (base dos itens mágicos)`];
    lines.push(`execute if score @s ${obj.cd} matches 1.. run title @s actionbar {"text":"Recarregando...","color":"gray"}`);
    magic.forEach(({ item }) => {
      const spec = itemSpec.get(item.id);
      if (f.components) {
        const pred = `minecraft:carrot_on_a_stick[minecraft:custom_data~{fp_item:"${spec.key}"}]`;
        lines.push(`execute unless score @s ${obj.cd} matches 1.. if items entity @s weapon.mainhand ${pred} run function ${fnId(`habilidade/${item.id}`)}`);
        lines.push(`execute unless score @s ${obj.cd} matches 1.. if items entity @s weapon.offhand ${pred} run function ${fnId(`habilidade/${item.id}`)}`);
      } else {
        lines.push(`execute unless score @s ${obj.cd} matches 1.. if entity @s[nbt={SelectedItem:{tag:{fp_item:"${spec.key}"}}}] run function ${fnId(`habilidade/${item.id}`)}`);
        lines.push(`execute unless score @s ${obj.cd} matches 1.. if entity @s[nbt={Inventory:[{Slot:-106b,tag:{fp_item:"${spec.key}"}}]}] run function ${fnId(`habilidade/${item.id}`)}`);
      }
      datapack[fnPath(`habilidade/${item.id}`)] = abilityFunction(item, f, obj, tag, fnId) ;
    });
    lines.push(`scoreboard players set @s ${obj.use} 0`);
    datapack[fnPath('usar')] = `${lines.join('\n')}\n`;
    if (magic.some(({ item }) => item.ability === 'bola_de_fogo')) {
      datapack[fnPath('habilidade/vetor')] = [
        '# Calcula a direção do olhar (diferença entre este marcador e o jogador) e lança a bola de fogo',
        `execute store result score #dx ${obj.tmp} run data get entity @s Pos[0] 1000`,
        `execute store result score #dy ${obj.tmp} run data get entity @s Pos[1] 1000`,
        `execute store result score #dz ${obj.tmp} run data get entity @s Pos[2] 1000`,
        `scoreboard players operation #dx ${obj.tmp} -= #px ${obj.tmp}`,
        `scoreboard players operation #dy ${obj.tmp} -= #py ${obj.tmp}`,
        `scoreboard players operation #dz ${obj.tmp} -= #pz ${obj.tmp}`,
        `execute store result entity @e[type=minecraft:small_fireball,tag=${tag.ball},limit=1,sort=nearest] Motion[0] double 0.0015 run scoreboard players get #dx ${obj.tmp}`,
        `execute store result entity @e[type=minecraft:small_fireball,tag=${tag.ball},limit=1,sort=nearest] Motion[1] double 0.0015 run scoreboard players get #dy ${obj.tmp}`,
        `execute store result entity @e[type=minecraft:small_fireball,tag=${tag.ball},limit=1,sort=nearest] Motion[2] double 0.0015 run scoreboard players get #dz ${obj.tmp}`,
        `tag @e[type=minecraft:small_fireball,tag=${tag.ball}] remove ${tag.ball}`,
        'kill @s',
        '',
      ].join('\n');
    }
  }

  /* ------------------------------ criaturas ---------------------------- */
  const byBaseMob = {};
  mobs.forEach(({ mob }) => {
    const base = javaBaseFor(mob, f);
    const mobTag = `${fk}_${mob.id}`;
    const lootId = `${ns}:entities/${mob.id}`;
    const customName = f.textObjects ? `CustomName:"${cmdText(mob.name)}"` : `CustomName:'{"text":"${cmdText(mob.name)}"}'`;
    const scale = SIZE_SCALE[mob.size] || 1;
    const lines = [
      `# Transforma esta criatura em "${cmdText(mob.name)}" (base: ${base})`,
      `tag @s add ${tag.variant}`,
      `tag @s add ${mobTag}`,
      `data merge entity @s {${customName},DeathLootTable:"${lootId}"}`,
      `attribute @s ${attrName(f, 'max_health')} base set ${mob.health}`,
      `data merge entity @s {Health:${mob.health}.0f}`,
      `attribute @s ${attrName(f, 'movement_speed')} base set ${mob.speed}`,
    ];
    if (mob.behavior !== 'passive' && mob.damage > 0) lines.push(`attribute @s ${attrName(f, 'attack_damage')} base set ${mob.damage}`);
    if (f.scaleAttr && scale !== 1) lines.push(`attribute @s ${attrName(f, 'scale')} base set ${scale}`);
    datapack[fnPath(`criaturas/virar_${mob.id}`)] = `${lines.join('\n')}\n`;
    datapack[fnPath(`criaturas/invocar_${mob.id}`)] = [
      `# Invoca "${cmdText(mob.name)}" onde o comando for executado`,
      `summon ${base} ~ ~ ~ {Tags:["${tag.checked}","${tag.fresh}"]}`,
      `execute as @e[tag=${tag.fresh},limit=1,sort=nearest] run function ${fnId(`criaturas/virar_${mob.id}`)}`,
      `tag @e[tag=${tag.fresh}] remove ${tag.fresh}`,
      '',
    ].join('\n');
    commands.push(`/function ${fnId(`criaturas/invocar_${mob.id}`)}  → invoca ${mob.name}`);

    datapack[`data/${ns}/${dir.loot}/entities/${mob.id}.json`] = json({
      type: 'minecraft:entity',
      pools: mob.drops.map((d) => {
        const count = d.min === d.max ? d.max : { min: d.min, max: d.max };
        const spec = itemSpec.get(d.item);
        const entry = spec ? itemEntry(spec, f, ns) : { type: 'minecraft:item', name: d.item.startsWith('minecraft:') ? d.item : 'minecraft:bone' };
        entry.functions = [...(entry.functions || []), { function: 'minecraft:set_count', count }];
        return { rolls: 1, entries: [entry] };
      }),
    });

    if (mob.spawn !== 'none') {
      const chance = mob.size === 'large' || mob.model === 'dragon' ? 0.06 : 0.14;
      datapack[`data/${ns}/${dir.pred}/chance_${mob.id}.json`] = json({ condition: 'minecraft:random_chance', chance });
      (byBaseMob[base] = byBaseMob[base] || []).push(mob);
    }
    datapack[`data/${ns}/${dir.adv}/cacar_${mob.id}.json`] = json({
      parent: `${ns}:inicio`,
      display: {
        icon: iconItem(f, 'minecraft:iron_sword'),
        title: { text: `Caçador: ${mob.name}` },
        description: { text: `Derrote ${mob.name}` },
        frame: mob.behavior === 'hostile' ? 'goal' : 'task',
      },
      criteria: { cacar: { trigger: 'minecraft:player_killed_entity', conditions: { entity: { nbt: `{Tags:["${mobTag}"]}` } } } },
    });
  });
  const checkFns = [];
  Object.entries(byBaseMob).forEach(([base, list]) => {
    const baseName = base.replace('minecraft:', '');
    const lines = [`# Primeira vez que este(a) ${baseName} é visto: pode virar uma criatura do pack`, `tag @s add ${tag.checked}`];
    list.forEach((mob, i) => {
      const guard = i === 0 ? '' : `if entity @s[tag=!${tag.variant}] `;
      lines.push(`execute ${guard}if predicate ${ns}:chance_${mob.id} run function ${fnId(`criaturas/virar_${mob.id}`)}`);
    });
    datapack[fnPath(`criaturas/checar_${baseName}`)] = `${lines.join('\n')}\n`;
    checkFns.push(`execute as @e[type=${base},tag=!${tag.checked}] run function ${fnId(`criaturas/checar_${baseName}`)}`);
  });

  /* ------------------------------ receitas ----------------------------- */
  const blockIds = new Set(custom.blocks.map((b) => b.id));
  const ing = (ref) => {
    if (ref.startsWith('#')) {
      const t = ref.slice(1).includes(':') ? ref.slice(1) : `minecraft:${ref.slice(1)}`;
      return f.stringIngredients ? `#${t}` : { tag: t };
    }
    return f.stringIngredients ? ref : { item: ref };
  };
  let n = 0;
  let skippedBlocks = 0;
  let skippedOld = 0;
  let skippedSmelt = 0;
  custom.recipes.filter((r) => !r.removed && !r.bedrockOnly).forEach((r) => {
    if (blockIds.has(r.result)) { skippedBlocks += 1; return; }
    const spec = itemSpec.get(r.result);
    if (!spec && !r.result.startsWith('minecraft:')) return; // item removido
    const crafting = r.type !== 'smelting';
    if (spec && !f.components && !(crafting && f.recipeCrafted)) {
      if (crafting) skippedOld += 1; else skippedSmelt += 1;
      return;
    }
    n += 1;
    const rid = `receita_${n}`;
    const useKnowledgeBook = spec && !f.components;
    let result;
    if (useKnowledgeBook) result = { item: 'minecraft:knowledge_book', count: 1 };
    else if (spec) result = { id: spec.base, count: r.count, components: itemComponents(spec, f, ns) };
    else result = f.components ? { id: r.result, count: r.count } : { item: r.result, count: r.count };

    let body;
    if (r.type === 'shaped') {
      const key = {};
      Object.entries(r.key).forEach(([sym, ref]) => { key[sym] = ing(ref); });
      body = { type: 'minecraft:crafting_shaped', pattern: r.pattern, key, result };
    } else if (r.type === 'shapeless') {
      body = { type: 'minecraft:crafting_shapeless', ingredients: r.ingredients.map(ing), result };
    } else {
      let smeltResult;
      if (f.components) smeltResult = spec ? { id: spec.base, count: r.count, components: itemComponents(spec, f, ns) } : { id: r.result, count: r.count };
      else smeltResult = r.result;
      body = { type: 'minecraft:smelting', ingredient: ing(r.input), result: smeltResult, experience: 0.35, cookingtime: 200 };
    }
    datapack[`data/${ns}/${dir.recipe}/${rid}.json`] = json(body);

    if (useKnowledgeBook) {
      // 1.20–1.20.4: a receita dá um "livro de conhecimento" que vira o item do pack.
      datapack[`data/${ns}/${dir.adv}/criar/${rid}.json`] = json({
        criteria: { criar: { trigger: 'minecraft:recipe_crafted', conditions: { recipe_id: `${ns}:${rid}` } } },
        rewards: { function: fnId(`criar/${rid}`) },
      });
      datapack[`data/${ns}/${dir.loot}/receitas/${rid}.json`] = json({
        pools: [{ rolls: 1, entries: [{ ...itemEntry(spec, f, ns), functions: [...itemEntry(spec, f, ns).functions, { function: 'minecraft:set_count', count: r.count }] }] }],
      });
      datapack[fnPath(`criar/${rid}`)] = [
        `# Troca o livro de conhecimento pelo item "${cmdText(spec.item.name)}"`,
        `advancement revoke @s only ${ns}:criar/${rid}`,
        `execute store result score @s ${obj.tmp} run clear @s minecraft:knowledge_book`,
        `execute if score @s ${obj.tmp} matches 1.. run function ${fnId(`criar/${rid}_repetir`)}`,
        '',
      ].join('\n');
      datapack[fnPath(`criar/${rid}_repetir`)] = [
        `loot give @s loot ${ns}:receitas/${rid}`,
        `scoreboard players remove @s ${obj.tmp} 1`,
        `execute if score @s ${obj.tmp} matches 1.. run function ${fnId(`criar/${rid}_repetir`)}`,
        '',
      ].join('\n');
    }
  });
  const bedrockOnly = custom.recipes.filter((r) => !r.removed && r.bedrockOnly).length;
  if (bedrockOnly) warnings.push(`${bedrockOnly} receita(s) usam itens do próprio pack como ingrediente — isso não existe em datapacks do Java, então elas ficaram de fora (os itens continuam disponíveis por drops e pelo kit).`);
  if (skippedBlocks) warnings.push(`${skippedBlocks} receita(s) de blocos novos ficaram no esqueleto de mod (blocos novos no Java precisam de mod).`);
  if (skippedOld) warnings.push(`${skippedOld} receita(s) que criam itens do pack precisam do Java 1.20 ou mais novo; na ${version} esses itens vêm só do kit e dos drops.`);
  if (skippedSmelt) warnings.push(`${skippedSmelt} receita(s) de fornalha que criam itens do pack precisam do Java 1.20.5 ou mais novo; na ${version} esses itens vêm só do kit e dos drops.`);

  /* ----------------------------- conquistas ---------------------------- */
  datapack[`data/${ns}/${dir.adv}/inicio.json`] = json({
    display: {
      icon: iconItem(f, items.length ? itemSpec.get(items[0].item.id).base : 'minecraft:book'),
      title: { text: name },
      description: { text: 'Conteúdo criado pelo ForjaPack' },
      background: f.textObjects ? 'minecraft:block/emerald_block' : 'minecraft:textures/block/emerald_block.png',
      frame: 'task',
      show_toast: true,
      announce_to_chat: false,
    },
    criteria: { entrar: { trigger: 'minecraft:tick' } },
  });

  /* ------------------------ load / tick / entrada ----------------------- */
  const load = [
    `# ${name} — gerado pelo ForjaPack para o Java ${version}`,
    `scoreboard objectives add ${obj.use} minecraft.used:minecraft.carrot_on_a_stick`,
    `scoreboard objectives add ${obj.cd} dummy`,
    `scoreboard objectives add ${obj.tmp} dummy`,
    'scoreboard objectives add fp_guia trigger',
    `tellraw @a ${JSON.stringify({ text: `[${cmdText(name)}] datapack carregado! Digite /trigger fp_guia para ver o guia.`, color: 'green' })}`,
  ];
  const tick = [
    `execute as @a[tag=!${tag.joined}] run function ${fnId('entrar')}`,
    'scoreboard players enable @a fp_guia',
    `execute as @a[scores={fp_guia=1..}] run function ${fnId('guia')}`,
  ];
  if (magic.length) {
    tick.push(`execute as @a[scores={${obj.use}=1..}] at @s run function ${fnId('usar')}`);
    tick.push(`scoreboard players remove @a[scores={${obj.cd}=1..}] ${obj.cd} 1`);
  }
  tick.push(...checkFns);
  datapack[fnPath('carregar')] = `${load.join('\n')}\n`;
  datapack[fnPath('tick')] = `${tick.join('\n')}\n`;
  datapack[`data/minecraft/${dir.fnTag}/load.json`] = json({ values: [fnId('carregar')] });
  datapack[`data/minecraft/${dir.fnTag}/tick.json`] = json({ values: [fnId('tick')] });

  const kit = (custom.starter_kit || []).filter((id) => itemSpec.has(id));
  datapack[fnPath('entrar')] = [
    '# Primeira entrada do jogador neste mundo',
    `tag @s add ${tag.joined}`,
    `scoreboard players set @s ${obj.cd} 0`,
    `tellraw @s ${JSON.stringify({ text: `[${cmdText(name)}] `, color: 'green', extra: [{ text: cmdText(custom.welcome_message || `Bem-vindo ao ${name}!`), color: 'white' }] })}`,
    ...kit.map((id) => `loot give @s loot ${ns}:items/${id}`),
    `tellraw @s ${JSON.stringify({ text: 'Digite /trigger fp_guia para ver tudo o que este pack adiciona.', color: 'gray' })}`,
    '',
  ].join('\n');

  /* --------------------------------- guia ------------------------------- */
  const guide = [`# Guia do pack (funciona sem cheats: /trigger fp_guia)`, `scoreboard players set @s fp_guia 0`];
  const tell = (text, color = 'white') => guide.push(`tellraw @s ${JSON.stringify({ text: cmdText(text), color })}`);
  tell(`===== ${name} =====`, 'green');
  if (items.length) {
    tell('Itens:', 'gold');
    items.forEach(({ item }) => {
      const extra = item.kind === 'magic' ? ` (habilidade: ${ABILITIES[item.ability]}, clique direito)` : '';
      tell(`- ${item.name}${extra}${item.description ? `: ${item.description}` : ''}`);
    });
  }
  if (mobs.length) {
    tell('Criaturas (aparecem sozinhas no mundo):', 'gold');
    mobs.forEach(({ mob }) => tell(`- ${mob.name}: vida ${mob.health}${mob.damage ? `, dano ${mob.damage}` : ''}`));
  }
  const javaRecipes = custom.recipes.filter((r) => !r.removed && !r.bedrockOnly && !blockIds.has(r.result));
  if (javaRecipes.length) {
    tell('Receitas:', 'gold');
    javaRecipes.slice(0, 20).forEach((r) => tell(`- ${recipeText(r, custom)}`));
  }
  if (commands.length) tell('Operadores: use /function para pegar itens e invocar criaturas.', 'gray');
  datapack[fnPath('guia')] = `${guide.join('\n')}\n`;

  if (!items.length) delete resourcepack['pack.png'];
  return { datapack, resourcepack: items.length ? resourcepack : {}, warnings, commands, enabled: true, objectives: obj };
}

function iconItem(f, id) {
  return f.components ? { id } : { item: id };
}

/** Texto (componente) no formato que os arquivos JSON daquela versão esperam dentro de componentes. */
function componentText(f, obj) {
  return f.textObjects ? obj : JSON.stringify(obj);
}

function attributeEntries(spec, f, ns, forComponent) {
  const { item } = spec;
  if (item.kind !== 'weapon' && item.kind !== 'tool') return [];
  const speed = item.kind === 'weapon' ? -2.4 : -2.8;
  const mods = [['attack_damage', item.damage - 1], ['attack_speed', speed]];
  return mods.map(([attr, amount], i) => {
    const m = { amount, operation: f.components ? 'add_value' : 'addition', slot: 'mainhand' };
    if (forComponent) {
      m.type = attrName(f, attr);
      if (f.attrId) m.id = `${ns}:${item.id}_${attr}`;
      else {
        m.name = `${ns}_${attr}`;
        m.uuid = uuidInts(`${spec.key}:${attr}:${i}`);
      }
    } else {
      m.attribute = attrName(f, attr);
      if (f.attrId) m.id = `${ns}:${item.id}_${attr}`;
      else m.name = `${ns}_${attr}`;
    }
    return m;
  });
}

function uuidInts(seed) {
  const a = hashString(seed); const b = hashString(`${seed}b`); const c = hashString(`${seed}c`); const d = hashString(`${seed}d`);
  return [a | 0, b | 0, c | 0, d | 0];
}

function nameText(item) {
  return { text: item.name, italic: false, color: KIND_COLOR[item.kind] || 'white' };
}

function loreText(item) {
  const lines = loreLines(item.description).map((l) => ({ text: l, italic: false, color: 'gray' }));
  if (item.kind === 'magic') lines.push({ text: `Habilidade: ${ABILITIES[item.ability]} (clique direito)`, italic: false, color: 'light_purple' });
  if (item.kind === 'food') lines.push({ text: `Fome: +${item.nutrition}`, italic: false, color: 'gold' });
  return lines;
}

/** Componentes (1.20.5+) que transformam o item base no item do pack. */
function baseComponents(spec, f) {
  const { item } = spec;
  const comps = { 'minecraft:custom_data': { fp_item: spec.key } };
  if (f.itemModel) comps['minecraft:item_model'] = spec.key;
  else comps['minecraft:custom_model_data'] = spec.cmd;
  if (item.kind === 'food') comps['minecraft:food'] = { nutrition: item.nutrition, saturation: Math.round(item.nutrition * 12) / 10 };
  if (['weapon', 'tool', 'armor'].includes(item.kind)) comps['minecraft:max_damage'] = item.durability;
  if (item.glint || item.kind === 'magic') comps['minecraft:enchantment_glint_override'] = true;
  return comps;
}

/** Componentes completos (com nome, descrição e atributos) para resultados de receitas. */
function itemComponents(spec, f, ns) {
  const comps = baseComponents(spec, f);
  comps['minecraft:item_name'] = componentText(f, nameText(spec.item));
  const lore = loreText(spec.item);
  if (lore.length) comps['minecraft:lore'] = lore.map((l) => componentText(f, l));
  const attrs = attributeEntries(spec, f, ns, true);
  if (attrs.length) comps['minecraft:attribute_modifiers'] = f.attrList ? attrs : { modifiers: attrs };
  return comps;
}

/** Entrada de tabela de saque que gera o item do pack (funciona em todas as versões 1.14+). */
function itemEntry(spec, f, ns) {
  const { item } = spec;
  const fns = [];
  if (f.components) {
    fns.push({ function: 'minecraft:set_components', components: baseComponents(spec, f) });
    fns.push({ function: 'minecraft:set_name', name: nameText(item), target: 'item_name' });
    const lore = loreText(item);
    if (lore.length) fns.push({ function: 'minecraft:set_lore', lore, mode: 'replace_all' });
  } else {
    const glint = item.glint || item.kind === 'magic' ? ',Enchantments:[{}]' : '';
    fns.push({ function: 'minecraft:set_nbt', tag: `{CustomModelData:${spec.cmd},fp_item:"${spec.key}"${glint}}` });
    fns.push({ function: 'minecraft:set_name', name: nameText(item) });
    const lore = loreText(item);
    if (lore.length) fns.push({ function: 'minecraft:set_lore', lore, replace: true });
  }
  const attrs = attributeEntries(spec, f, ns, false);
  if (attrs.length) fns.push({ function: 'minecraft:set_attributes', modifiers: attrs });
  return { type: 'minecraft:item', name: spec.base, functions: fns };
}

function abilityFunction(item, f, obj, tag, fnId) {
  const ticks = (ABILITY_COOLDOWN[item.ability] || 3) * 20;
  const head = [`# Habilidade "${ABILITIES[item.ability]}" do item ${cmdText(item.name)}`, `scoreboard players set @s ${obj.cd} ${ticks}`];
  const body = {
    cura: [
      'effect give @s minecraft:instant_health 1 1',
      'effect give @s minecraft:regeneration 5 0',
      'particle minecraft:heart ~ ~2 ~ 0.5 0.5 0.5 0 8',
      'playsound minecraft:entity.player.levelup player @s ~ ~ ~ 1 1.4',
    ],
    velocidade: ['effect give @s minecraft:speed 12 1', 'playsound minecraft:entity.illusioner.cast_spell player @s'],
    visao_noturna: ['effect give @s minecraft:night_vision 60 0', 'playsound minecraft:entity.experience_orb.pickup player @s'],
    raio: ['execute positioned ^ ^ ^8 run summon minecraft:lightning_bolt ~ ~ ~'],
    bola_de_fogo: [
      `execute anchored eyes positioned ^ ^ ^1.6 run summon minecraft:small_fireball ~ ~ ~ {Tags:["${tag.ball}"]}`,
      `execute store result score #px ${obj.tmp} run data get entity @s Pos[0] 1000`,
      `execute store result score #py ${obj.tmp} run data get entity @s Pos[1] 1000`,
      `execute store result score #pz ${obj.tmp} run data get entity @s Pos[2] 1000`,
      `execute positioned ^ ^ ^1 run summon minecraft:area_effect_cloud ~ ~ ~ {Tags:["${tag.dir}"],Duration:2}`,
      `execute as @e[type=minecraft:area_effect_cloud,tag=${tag.dir},limit=1,sort=nearest] run function ${fnId('habilidade/vetor')}`,
      'playsound minecraft:entity.blaze.shoot player @a ~ ~ ~ 1 1',
    ],
    salto: ['effect give @s minecraft:jump_boost 10 3', 'effect give @s minecraft:slow_falling 12 0', 'playsound minecraft:entity.rabbit.jump player @s'],
    forca: ['effect give @s minecraft:strength 15 1', 'playsound minecraft:entity.ravager.roar player @s'],
    resistencia: ['effect give @s minecraft:resistance 15 1', 'playsound minecraft:item.armor.equip_iron player @s'],
  }[item.ability] || [];
  return `${[...head, ...body, `title @s actionbar ${JSON.stringify({ text: `${cmdText(item.name)}!`, color: 'light_purple' })}`].join('\n')}\n`;
}

