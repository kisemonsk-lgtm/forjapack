/**
 * Gerador do addon Bedrock: behavior pack (BP) + resource pack (RP).
 *
 * Tudo segue a versão escolhida:
 *  - min_engine_version do manifest = motor da versão (ex.: 26.10 -> [1, 26, 10]);
 *  - módulos @minecraft/server e @minecraft/server-ui na versão estável daquele jogo;
 *  - componentes de item/entidade compatíveis com o motor (ex.: melee_box_attack só a partir do 1.20.80).
 */
import { engineArray, compareVersions, BEDROCK_MIN_CUSTOM_CONTENT } from '../data/bedrock-data.js';
import { geometryId, toBedrockGeometry, toBedrockAnimations, SIZE_SCALE } from './models.js';
import { blockRenderMethod, armorTexture } from './textures.js';
import { bedrockScript, ABILITY_COOLDOWN } from './bedrock-script.js';

const json = (obj) => `${JSON.stringify(obj, null, 2)}\n`;

const BLOCK_SOUND = {
  stone: 'stone', ore: 'stone', bricks: 'stone', metal: 'metal', crystal: 'amethyst_block', planks: 'wood',
  log: 'wood', leaves: 'grass', lamp: 'glass', glass: 'glass', sand: 'sand', wool: 'cloth',
};

/** Texto seguro para arquivos .lang (uma linha, sem "="). */
const langText = (s) => String(s || '').replace(/[\r\n=]+/g, ' ').trim();

/**
 * @param {object} p
 * @param {object} p.pack     pack salvo (nome, descrição, autor)
 * @param {object} p.custom   conteúdo criado do zero (sanitizado)
 * @param {object} p.assets   texturas e modelos (buildAssets)
 * @param {{name:string, engine:string, server:string|null, serverUi:string|null}} p.version
 * @param {string} p.ns       namespace (ex.: fp_reino)
 * @param {object} p.uuids    UUIDs fixos do pack
 * @param {number} p.build    número da versão do pack (sobe a cada exportação)
 */
export function generateBedrock({ pack, custom, assets, version, ns, uuids, build }) {
  const bp = {};
  const rp = {};
  const warnings = [];
  const engine = version.engine;
  const ge = (v) => compareVersions(engine, v) >= 0;
  const canCustom = ge(BEDROCK_MIN_CUSTOM_CONTENT);
  const packVersion = [1, 0, Math.max(0, build | 0)];
  const name = pack.name || 'Meu Addon';
  const minEngine = engineArray(engine);
  const hasScript = canCustom && Boolean(version.server);
  const hasUi = hasScript && Boolean(version.serverUi);

  const items = canCustom ? assets.items : [];
  const blocks = canCustom ? assets.blocks : [];
  const mobs = canCustom ? assets.mobs : [];
  if (!canCustom && (assets.items.length || assets.blocks.length || assets.mobs.length)) {
    warnings.push(`Itens, blocos e criaturas novos precisam do Bedrock ${BEDROCK_MIN_CUSTOM_CONTENT} ou mais novo. Nesta versão o addon leva só o manifesto e o ícone.`);
  }

  /* ----------------------------- manifests ----------------------------- */
  const description = `${(pack.description || '').slice(0, 120)}${(pack.description || '').length > 120 ? '…' : ''}\nCriado com o ForjaPack para o Bedrock ${version.name}.`;
  const metadata = { authors: [pack.author || 'ForjaPack'], generated_with: { forjapack: ['1.0.0'] } };

  const bpManifest = {
    format_version: 2,
    header: { name: `${name} BP`, description, uuid: uuids.bpHeader, version: packVersion, min_engine_version: minEngine },
    modules: [{ type: 'data', uuid: uuids.bpData, version: packVersion }],
    dependencies: [{ uuid: uuids.rpHeader, version: packVersion }],
    metadata,
  };
  if (hasScript) {
    bpManifest.modules.push({ type: 'script', language: 'javascript', uuid: uuids.bpScript, entry: 'scripts/main.js', version: packVersion });
    bpManifest.dependencies.push({ module_name: '@minecraft/server', version: version.server });
    if (hasUi) bpManifest.dependencies.push({ module_name: '@minecraft/server-ui', version: version.serverUi });
  }
  bp['manifest.json'] = json(bpManifest);
  rp['manifest.json'] = json({
    format_version: 2,
    header: { name: `${name} RP`, description, uuid: uuids.rpHeader, version: packVersion, min_engine_version: minEngine },
    modules: [{ type: 'resources', uuid: uuids.rpRes, version: packVersion }],
    metadata,
  });
  const icon = assets.icon.toPNG();
  bp['pack_icon.png'] = icon;
  rp['pack_icon.png'] = icon;

  const lang = [`## ${name} — gerado pelo ForjaPack`, `pack.name=${langText(name)}`, `pack.description=${langText(pack.description || name)}`];
  const itemTextures = {};
  const terrainTextures = {};
  const blocksJson = { format_version: [1, 1, 0] };

  /* ------------------------------- itens ------------------------------- */
  const itemIdsAll = new Set(items.map((x) => x.item.id));
  items.forEach(({ item, texture }) => {
    const id = `${ns}:${item.id}`;
    const tex = `${ns}_${item.id}`;
    rp[`textures/items/${ns}/${item.id}.png`] = texture.toPNG();
    itemTextures[tex] = { textures: `textures/items/${ns}/${item.id}` };
    bp[`items/${item.id}.json`] = json(itemJson(item, id, tex, ns));
    if (item.kind === 'armor') {
      rp[`textures/models/armor/${ns}/${item.id}.png`] = armorTexture(item).toPNG();
      rp[`attachables/${item.id}.json`] = json(armorAttachable(id, `textures/models/armor/${ns}/${item.id}`));
    }
  });

  // Livro-guia (abre o menu do pack via script).
  const guideId = `${ns}:guia`;
  if (hasUi) {
    rp[`textures/items/${ns}/guia.png`] = assets.guide.toPNG();
    itemTextures[`${ns}_guia`] = { textures: `textures/items/${ns}/guia` };
    bp['items/guia.json'] = json({
      format_version: '1.20.50',
      'minecraft:item': {
        description: { identifier: guideId, menu_category: { category: 'items' } },
        components: {
          'minecraft:icon': `${ns}_guia`,
          'minecraft:display_name': { value: `Guia: ${name}` },
          'minecraft:max_stack_size': 1,
          'minecraft:glint': true,
        },
      },
    });
  }

  /* ------------------------------- blocos ------------------------------ */
  blocks.forEach(({ block, texture }) => {
    const id = `${ns}:${block.id}`;
    const tex = `${ns}_${block.id}`;
    rp[`textures/blocks/${ns}/${block.id}.png`] = texture.toPNG();
    terrainTextures[tex] = { textures: `textures/blocks/${ns}/${block.id}` };
    blocksJson[id] = { sound: BLOCK_SOUND[block.style] || 'stone' };
    const renderMethod = blockRenderMethod(block.style);
    const components = {
      'minecraft:destructible_by_mining': { seconds_to_destroy: Math.round(Math.min(60, Math.max(0.3, block.hardness * 1.5)) * 10) / 10 },
      'minecraft:destructible_by_explosion': { explosion_resistance: Math.round(Math.min(1200, block.hardness * 3)) },
      'minecraft:material_instances': { '*': { texture: tex, render_method: renderMethod } },
      'minecraft:map_color': block.color,
      'minecraft:loot': `loot_tables/blocks/${block.id}.json`,
    };
    if (block.light > 0) components['minecraft:light_emission'] = block.light;
    if (renderMethod !== 'opaque') components['minecraft:light_dampening'] = 0;
    bp[`blocks/${block.id}.json`] = json({
      format_version: '1.20.50',
      'minecraft:block': {
        description: { identifier: id, menu_category: { category: 'construction' } },
        components,
      },
    });
    const drop = block.drops_item ? bedrockItemRef(block.drops_item, ns, itemIdsAll) : id;
    bp[`loot_tables/blocks/${block.id}.json`] = json({
      pools: [{ rolls: 1, entries: [{ type: 'item', name: drop || id, weight: 1 }] }],
    });
    lang.push(`tile.${id}.name=${langText(block.name)}`);
  });

  /* ------------------------------ criaturas ---------------------------- */
  mobs.forEach(({ mob, model, texture }) => {
    const id = `${ns}:${mob.id}`;
    bp[`entities/${mob.id}.json`] = json(entityJson(mob, model, id, ge));
    if (mob.spawn !== 'none') bp[`spawn_rules/${mob.id}.json`] = json(spawnRules(mob, id));
    bp[`loot_tables/entities/${mob.id}.json`] = json({
      pools: mob.drops.length
        ? mob.drops.map((d) => ({
          rolls: 1,
          entries: [{
            type: 'item',
            name: bedrockItemRef(d.item, ns, itemIdsAll) || 'minecraft:bone',
            weight: 1,
            functions: [{ function: 'set_count', count: { min: d.min, max: d.max } }],
          }],
        }))
        : [],
    });

    rp[`textures/entity/${ns}/${mob.id}.png`] = texture.toPNG();
    rp[`models/entity/${mob.id}.geo.json`] = json(toBedrockGeometry(model, ns, mob.id));
    const anims = toBedrockAnimations(model, ns, mob.id);
    rp[`animations/${mob.id}.animation.json`] = json(anims.file);
    rp[`entity/${mob.id}.entity.json`] = json({
      format_version: '1.10.0',
      'minecraft:client_entity': {
        description: {
          identifier: id,
          materials: { default: 'entity_alphatest' },
          textures: { default: `textures/entity/${ns}/${mob.id}` },
          geometry: { default: geometryId(ns, mob.id) },
          animations: anims.used,
          scripts: { animate: Object.keys(anims.used) },
          render_controllers: ['controller.render.default'],
          spawn_egg: { base_color: mob.color, overlay_color: mob.secondary_color },
        },
      },
    });
    lang.push(`entity.${id}.name=${langText(mob.name)}`);
    lang.push(`item.spawn_egg.entity.${id}.name=Ovo de ${langText(mob.name)}`);
  });

  /* ------------------------------ receitas ----------------------------- */
  const blockIds = new Set(blocks.map((x) => x.block.id));
  const validRef = (ref) => ref.startsWith('minecraft:') || ref.startsWith('#') || itemIdsAll.has(ref) || blockIds.has(ref);
  let recipeN = 0;
  (canCustom ? custom.recipes : []).filter((r) => !r.removed).forEach((r) => {
    const refs = [r.result, ...(r.ingredients || []), ...Object.values(r.key || {}), r.input].filter(Boolean);
    if (!refs.every(validRef)) {
      warnings.push(`Receita de "${r.result}" ignorada no Bedrock: usa um item que foi removido do plano.`);
      return;
    }
    recipeN += 1;
    const rid = `${ns}:receita_${recipeN}_${r.result.replace(/^.*:/, '')}`.slice(0, 64);
    const ing = (ref) => (ref.startsWith('#') ? { tag: ref.slice(1).includes(':') ? ref.slice(1) : `minecraft:${ref.slice(1)}` } : { item: bedrockItemRef(ref, ns, itemIdsAll, blockIds) });
    const result = { item: bedrockItemRef(r.result, ns, itemIdsAll, blockIds), count: r.count };
    let body;
    if (r.type === 'shaped') {
      const key = {};
      Object.entries(r.key).forEach(([sym, ref]) => { key[sym] = ing(ref); });
      body = { 'minecraft:recipe_shaped': { description: { identifier: rid }, tags: ['crafting_table'], pattern: r.pattern, key, unlock: [{ context: 'AlwaysUnlocked' }], result } };
    } else if (r.type === 'shapeless') {
      body = { 'minecraft:recipe_shapeless': { description: { identifier: rid }, tags: ['crafting_table'], ingredients: r.ingredients.map(ing), unlock: [{ context: 'AlwaysUnlocked' }], result } };
    } else {
      const isFood = items.some((x) => x.item.id === r.result && x.item.kind === 'food');
      body = { 'minecraft:recipe_furnace': { description: { identifier: rid }, tags: isFood ? ['furnace', 'smoker', 'campfire'] : ['furnace'], input: bedrockItemRef(r.input, ns, itemIdsAll, blockIds), output: result.item } };
    }
    bp[`recipes/receita_${recipeN}.json`] = json({ format_version: '1.20.10', ...body });
  });

  if (hasUi) {
    bp['recipes/guia.json'] = json({
      format_version: '1.20.10',
      'minecraft:recipe_shapeless': {
        description: { identifier: `${ns}:receita_guia` },
        tags: ['crafting_table'],
        ingredients: [{ item: 'minecraft:book' }, { item: 'minecraft:stick' }],
        unlock: [{ context: 'AlwaysUnlocked' }],
        result: { item: guideId, count: 1 },
      },
    });
  }

  /* ---------------------------- scripts e RP ---------------------------- */
  if (hasScript) {
    bp['scripts/main.js'] = bedrockScript({ pack, custom: { ...custom, items: items.map((x) => x.item), blocks: blocks.map((x) => x.block), mobs: mobs.map((x) => x.mob) }, ns, hasUi, name });
  }
  rp['texts/en_US.lang'] = `${lang.join('\n')}\n`;
  rp['texts/pt_BR.lang'] = `${lang.join('\n')}\n`;
  rp['texts/languages.json'] = json(['en_US', 'pt_BR']);
  if (Object.keys(itemTextures).length) {
    rp['textures/item_texture.json'] = json({ resource_pack_name: name, texture_name: 'atlas.items', texture_data: itemTextures });
  }
  if (Object.keys(terrainTextures).length) {
    rp['textures/terrain_texture.json'] = json({ resource_pack_name: name, texture_name: 'atlas.terrain', padding: 8, num_mip_levels: 4, texture_data: terrainTextures });
    rp['blocks.json'] = json(blocksJson);
  }
  return { bp, rp, warnings, hasScript, hasUi };
}

/** Converte uma referência do plano ("minecraft:x", "#planks" ou id próprio) para o Bedrock. */
function bedrockItemRef(ref, ns, itemIds, blockIds = new Set()) {
  if (!ref) return null;
  if (ref.startsWith('minecraft:')) return ref;
  if (itemIds.has(ref) || blockIds.has(ref)) return `${ns}:${ref}`;
  return null;
}

function itemJson(item, id, tex, ns) {
  const comps = {
    'minecraft:icon': tex,
    'minecraft:display_name': { value: item.name },
  };
  let category = 'items';
  switch (item.kind) {
    case 'food':
      comps['minecraft:max_stack_size'] = 64;
      comps['minecraft:food'] = { nutrition: item.nutrition, saturation_modifier: 0.6, can_always_eat: false };
      comps['minecraft:use_modifiers'] = { use_duration: 1.6, movement_modifier: 0.35 };
      comps['minecraft:use_animation'] = 'eat';
      break;
    case 'weapon':
      category = 'equipment';
      comps['minecraft:max_stack_size'] = 1;
      comps['minecraft:hand_equipped'] = true;
      comps['minecraft:damage'] = item.damage;
      comps['minecraft:durability'] = { max_durability: item.durability };
      comps['minecraft:enchantable'] = { slot: 'sword', value: 14 };
      comps['minecraft:can_destroy_in_creative'] = false;
      comps['minecraft:tags'] = { tags: ['minecraft:is_sword'] };
      break;
    case 'tool':
      category = 'equipment';
      comps['minecraft:max_stack_size'] = 1;
      comps['minecraft:hand_equipped'] = true;
      comps['minecraft:damage'] = Math.max(2, Math.round(item.damage / 2));
      comps['minecraft:durability'] = { max_durability: item.durability };
      comps['minecraft:enchantable'] = { slot: 'pickaxe', value: 14 };
      comps['minecraft:digger'] = {
        use_efficiency: true,
        destroy_speeds: [
          { block: { tags: "query.any_tag('stone', 'metal', 'rock', 'diamond_pick_diggable', 'iron_pick_diggable', 'stone_pick_diggable')" }, speed: 8 },
        ],
      };
      comps['minecraft:tags'] = { tags: ['minecraft:is_pickaxe', 'minecraft:is_tool'] };
      break;
    case 'magic':
      category = 'equipment';
      comps['minecraft:max_stack_size'] = 1;
      comps['minecraft:hand_equipped'] = true;
      comps['minecraft:glint'] = true;
      comps['minecraft:cooldown'] = { category: `${ns}_magia_${item.id}`, duration: ABILITY_COOLDOWN[item.ability] || 3 };
      break;
    case 'armor':
      category = 'equipment';
      comps['minecraft:max_stack_size'] = 1;
      comps['minecraft:wearable'] = { slot: 'slot.armor.chest', protection: 6 };
      comps['minecraft:durability'] = { max_durability: item.durability };
      comps['minecraft:enchantable'] = { slot: 'armor_torso', value: 12 };
      comps['minecraft:tags'] = { tags: ['minecraft:is_armor'] };
      break;
    default:
      comps['minecraft:max_stack_size'] = 64;
  }
  if (item.glint) comps['minecraft:glint'] = true;
  return {
    format_version: '1.20.50',
    'minecraft:item': { description: { identifier: id, menu_category: { category } }, components: comps },
  };
}

function armorAttachable(id, texturePath) {
  return {
    format_version: '1.10.0',
    'minecraft:attachable': {
      description: {
        identifier: id,
        materials: { default: 'armor', enchanted: 'armor_enchanted' },
        textures: { default: texturePath, enchanted: 'textures/misc/enchanted_item_glint' },
        geometry: { default: 'geometry.humanoid.armor.chestplate' },
        scripts: { parent_setup: 'variable.chest_layer_visible = 0.0;' },
        render_controllers: ['controller.render.armor'],
      },
    },
  };
}

function entityJson(mob, model, id, ge) {
  const scale = SIZE_SCALE[mob.size] || 1;
  const box = model.box;
  const hostile = mob.behavior === 'hostile';
  const fights = mob.behavior !== 'passive';
  const family = [mob.id, 'mob', hostile ? 'monster' : 'animal'];
  const comps = {
    'minecraft:type_family': { family },
    'minecraft:health': { value: mob.health, max: mob.health },
    'minecraft:collision_box': { width: round2(box.width * scale), height: round2(box.height * scale) },
    'minecraft:scale': { value: scale },
    'minecraft:physics': mob.flying ? { has_gravity: false } : {},
    'minecraft:pushable': { is_pushable: true, is_pushable_by_piston: true },
    'minecraft:movement': { value: mob.speed },
    'minecraft:breathable': { total_supply: 15, suffocate_time: 0 },
    'minecraft:nameable': {},
    'minecraft:loot': { table: `loot_tables/entities/${mob.id}.json` },
    'minecraft:despawn': { despawn_from_distance: {} },
    'minecraft:experience_reward': { on_death: hostile ? 'query.last_hit_by_player ? 5 : 0' : 'query.last_hit_by_player ? math.random_integer(1, 3) : 0' },
    'minecraft:behavior.float': { priority: 0 },
    'minecraft:behavior.look_at_player': { priority: 7, look_distance: 6, probability: 0.02 },
    'minecraft:behavior.random_look_around': { priority: 8 },
  };
  if (mob.flying) {
    Object.assign(comps, {
      'minecraft:navigation.hover': { can_path_over_water: true, can_sink: false, can_pass_doors: false, can_path_from_air: true, avoid_water: true, avoid_damage_blocks: true, avoid_sun: false },
      'minecraft:movement.hover': {},
      'minecraft:flying_speed': { value: round2(Math.max(0.1, mob.speed * 0.8)) },
      'minecraft:can_fly': {},
      'minecraft:jump.static': {},
      'minecraft:behavior.random_hover': { priority: 6, xz_dist: 8, y_dist: 6, y_offset: -1, interval: 1, hover_height: [1, 5] },
    });
  } else {
    Object.assign(comps, {
      'minecraft:navigation.walk': { can_path_over_water: true, avoid_water: true, avoid_damage_blocks: true, can_open_doors: false },
      'minecraft:movement.basic': {},
      'minecraft:jump.static': {},
      'minecraft:can_climb': {},
      'minecraft:behavior.random_stroll': { priority: 6, speed_multiplier: 1 },
    });
  }
  if (fights) {
    comps['minecraft:attack'] = { damage: mob.damage };
    comps['minecraft:behavior.hurt_by_target'] = { priority: 1 };
    const melee = ge('1.20.80') ? 'minecraft:behavior.melee_box_attack' : 'minecraft:behavior.melee_attack';
    comps[melee] = { priority: 3, speed_multiplier: 1.2, track_target: true };
  }
  if (hostile) {
    comps['minecraft:behavior.nearest_attackable_target'] = {
      priority: 2,
      must_see: true,
      reselect_targets: true,
      entity_types: [{ filters: { any_of: [{ test: 'is_family', subject: 'other', value: 'player' }] }, max_dist: 16 }],
    };
  } else if (!fights) {
    comps['minecraft:behavior.panic'] = { priority: 1, speed_multiplier: 1.3 };
    comps['minecraft:leashable'] = { soft_distance: 4, hard_distance: 6, max_distance: 10 };
  }
  const newFormat = ge('1.21.0');
  const description = { identifier: id, is_spawnable: true, is_summonable: true };
  if (newFormat) description.spawn_category = hostile ? 'monster' : 'creature';
  return {
    format_version: newFormat ? '1.21.0' : '1.20.10',
    'minecraft:entity': { description, components: comps },
  };
}

function spawnRules(mob, id) {
  const hostile = mob.behavior === 'hostile';
  const big = mob.size === 'large' || mob.model === 'dragon';
  const cond = {};
  const biome = { overworld: 'overworld', caves: 'overworld', nether: 'nether', end: 'the_end' }[mob.spawn] || 'overworld';
  if (mob.spawn === 'caves') cond['minecraft:spawns_underground'] = {};
  else {
    cond['minecraft:spawns_on_surface'] = {};
    if (hostile && mob.spawn === 'overworld') cond['minecraft:spawns_underground'] = {};
  }
  if (hostile && mob.spawn !== 'end') {
    cond['minecraft:brightness_filter'] = { min: 0, max: 7, adjust_for_weather: true };
    cond['minecraft:difficulty_filter'] = { min: 'easy', max: 'hard' };
  } else if (!hostile && mob.spawn === 'overworld') {
    cond['minecraft:brightness_filter'] = { min: 7, max: 15, adjust_for_weather: false };
  }
  cond['minecraft:weight'] = { default: big ? 6 : hostile ? 30 : 20 };
  cond['minecraft:herd'] = { min_size: 1, max_size: big ? 1 : hostile ? 2 : 3 };
  cond['minecraft:biome_filter'] = { test: 'has_biome_tag', value: biome };
  return {
    format_version: '1.8.0',
    'minecraft:spawn_rules': {
      description: { identifier: id, population_control: hostile ? 'monster' : 'animal' },
      conditions: [cond],
    },
  };
}

const round2 = (n) => Math.round(n * 100) / 100;

