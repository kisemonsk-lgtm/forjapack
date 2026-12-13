/**
 * Itens vanilla que podem ser usados como ingrediente em receitas geradas.
 * Só entram IDs que existem com o MESMO nome no Java e no Bedrock, para receitas
 * funcionarem nas duas edições. `since` = primeira versão (Java / Bedrock) com o item.
 */
const ITEMS = {
  // Minérios e materiais
  diamond: {}, emerald: {}, iron_ingot: {}, gold_ingot: {}, iron_nugget: {}, gold_nugget: {},
  coal: {}, charcoal: {}, redstone: {}, lapis_lazuli: {}, quartz: {}, glowstone_dust: {},
  netherite_ingot: { java: '1.16', bedrock: '1.16.0' }, netherite_scrap: { java: '1.16', bedrock: '1.16.0' },
  copper_ingot: { java: '1.17', bedrock: '1.17.0' }, amethyst_shard: { java: '1.17', bedrock: '1.17.0' },
  echo_shard: { java: '1.19', bedrock: '1.19.0' },
  flint: {}, clay_ball: {}, brick: {}, nether_brick: {}, obsidian: {}, cobblestone: {}, stone: {},
  sand: {}, gravel: {}, glass: {}, iron_block: {}, gold_block: {}, diamond_block: {}, emerald_block: {},
  prismarine_shard: {}, prismarine_crystals: {},
  // Partes de criaturas
  stick: {}, string: {}, leather: {}, feather: {}, bone: {}, bone_meal: {}, slime_ball: {}, gunpowder: {},
  blaze_rod: {}, blaze_powder: {}, ender_pearl: {}, ender_eye: {}, ghast_tear: {}, magma_cream: {},
  spider_eye: {}, rotten_flesh: {}, rabbit_hide: {}, rabbit_foot: {}, ink_sac: {},
  phantom_membrane: {}, shulker_shell: {}, nether_star: {}, dragon_breath: {}, nautilus_shell: {},
  heart_of_the_sea: {}, honeycomb: { java: '1.15', bedrock: '1.14.0' },
  // Comida e fazenda
  wheat: {}, bread: {}, apple: {}, golden_apple: {}, carrot: {}, golden_carrot: {}, potato: {}, baked_potato: {},
  beetroot: {}, egg: {}, sugar: {}, milk_bucket: {}, cocoa_beans: {}, pumpkin: {}, melon_slice: {},
  sweet_berries: {}, honey_bottle: { java: '1.15', bedrock: '1.14.0' }, cooked_beef: {}, beef: {},
  cooked_porkchop: {}, porkchop: {}, cooked_chicken: {}, chicken: {}, cooked_mutton: {}, mutton: {},
  cod: {}, cooked_cod: {}, salmon: {}, cooked_salmon: {}, dried_kelp: {}, kelp: {}, sugar_cane: {},
  cactus: {}, bamboo: {}, mushroom_stew: {}, bowl: {},
  // Objetos
  paper: {}, book: {}, bucket: {}, water_bucket: {}, torch: {}, chest: {}, crafting_table: {}, furnace: {},
  compass: {}, clock: {}, name_tag: {}, saddle: {}, lead: {}, arrow: {}, bow: {}, shield: {},
  iron_sword: {}, diamond_sword: {}, iron_pickaxe: {}, diamond_pickaxe: {}, totem_of_undying: {},
};

/** Tags de ingredientes aceitas nas duas edições. */
export const INGREDIENT_TAGS = ['planks', 'logs'];

function versionAtLeast(have, need) {
  const a = String(have).split('.').map((n) => parseInt(n, 10) || 0);
  const b = String(need).split('.').map((n) => parseInt(n, 10) || 0);
  // "26.4" (Java novo) é sempre maior que "1.x".
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return true;
}

/**
 * Verifica se um ingrediente vanilla é válido para a edição/versão.
 * Aceita "minecraft:diamond", "diamond" ou tags "#minecraft:planks".
 */
export function isValidVanillaIngredient(id, edition, version) {
  const raw = String(id || '').trim();
  if (raw.startsWith('#')) return INGREDIENT_TAGS.includes(raw.replace(/^#(minecraft:)?/, ''));
  const name = raw.replace(/^minecraft:/, '');
  const info = ITEMS[name];
  if (!info) return false;
  const need = edition === 'java' ? info.java : info.bedrock;
  if (!need) return true;
  if (edition === 'bedrock') return versionAtLeast(version, need);
  // Java: versões do tipo "26.x" são as mais novas.
  if (/^\d{2}\./.test(version)) return true;
  return versionAtLeast(version, need);
}

export const VANILLA_ITEM_IDS = Object.keys(ITEMS);

/**
 * Item base do Java para cada tipo de item personalizado (o datapack muda nome,
 * modelo e componentes do item base).
 */
export const JAVA_BASE_ITEM = {
  material: 'minecraft:paper',
  food: 'minecraft:bread',
  weapon: 'minecraft:iron_sword',
  tool: 'minecraft:iron_pickaxe',
  magic: 'minecraft:carrot_on_a_stick', // permite detectar o clique direito com placar
  armor: 'minecraft:iron_chestplate',
  guide: 'minecraft:book',
};

/** Criatura vanilla usada como base de uma criatura personalizada no datapack Java. */
export function javaBaseMob(mob) {
  if (mob.java_base && /^minecraft:[a-z_]+$/.test(mob.java_base)) return mob.java_base;
  if (mob.flying) return mob.behavior === 'passive' ? 'minecraft:parrot' : 'minecraft:phantom';
  switch (mob.model) {
    case 'dragon': return 'minecraft:ravager';
    case 'biped': return mob.behavior === 'passive' ? 'minecraft:villager' : 'minecraft:zombie';
    case 'blob': return mob.behavior === 'passive' ? 'minecraft:allay' : 'minecraft:vex';
    case 'bird': return 'minecraft:parrot';
    case 'quadruped':
    default:
      if (mob.behavior === 'hostile') return mob.size === 'large' ? 'minecraft:ravager' : 'minecraft:spider';
      if (mob.behavior === 'neutral') return 'minecraft:wolf';
      return mob.size === 'small' ? 'minecraft:rabbit' : 'minecraft:cow';
  }
}

/** Nomes em português (como aparecem no jogo) dos itens vanilla usados em receitas. */
export const PT_NAMES = {
  diamond: 'Diamante', emerald: 'Esmeralda', iron_ingot: 'Barra de ferro', gold_ingot: 'Barra de ouro',
  iron_nugget: 'Pepita de ferro', gold_nugget: 'Pepita de ouro', coal: 'Carvão', charcoal: 'Carvão vegetal',
  redstone: 'Pó de redstone', lapis_lazuli: 'Lápis-lazúli', quartz: 'Quartzo do Nether', glowstone_dust: 'Pó de pedra luminosa',
  netherite_ingot: 'Barra de netherita', netherite_scrap: 'Fragmento de netherita', copper_ingot: 'Barra de cobre',
  amethyst_shard: 'Fragmento de ametista', echo_shard: 'Fragmento de eco', flint: 'Sílex', clay_ball: 'Argila',
  brick: 'Tijolo', nether_brick: 'Tijolo do Nether', obsidian: 'Obsidiana', cobblestone: 'Pedregulho', stone: 'Pedra',
  sand: 'Areia', gravel: 'Cascalho', glass: 'Vidro', iron_block: 'Bloco de ferro', gold_block: 'Bloco de ouro',
  diamond_block: 'Bloco de diamante', emerald_block: 'Bloco de esmeralda', prismarine_shard: 'Fragmento de prismarinho',
  prismarine_crystals: 'Cristais de prismarinho', stick: 'Graveto', string: 'Linha', leather: 'Couro', feather: 'Pena',
  bone: 'Osso', bone_meal: 'Farinha de osso', slime_ball: 'Bola de slime', gunpowder: 'Pólvora', blaze_rod: 'Vara de blaze',
  blaze_powder: 'Pó de blaze', ender_pearl: 'Pérola do End', ender_eye: 'Olho do End', ghast_tear: 'Lágrima de ghast',
  magma_cream: 'Creme de magma', spider_eye: 'Olho de aranha', rotten_flesh: 'Carne podre', rabbit_hide: 'Pele de coelho',
  rabbit_foot: 'Pé de coelho', ink_sac: 'Bolsa de tinta', phantom_membrane: 'Membrana de phantom', shulker_shell: 'Casco de shulker',
  nether_star: 'Estrela do Nether', dragon_breath: 'Bafo do dragão', nautilus_shell: 'Concha de náutilo',
  heart_of_the_sea: 'Coração do mar', honeycomb: 'Favo de mel', wheat: 'Trigo', bread: 'Pão', apple: 'Maçã',
  golden_apple: 'Maçã dourada', carrot: 'Cenoura', golden_carrot: 'Cenoura dourada', potato: 'Batata', baked_potato: 'Batata assada',
  beetroot: 'Beterraba', egg: 'Ovo', sugar: 'Açúcar', milk_bucket: 'Balde de leite', cocoa_beans: 'Sementes de cacau',
  pumpkin: 'Abóbora', melon_slice: 'Fatia de melancia', sweet_berries: 'Bagas doces', honey_bottle: 'Garrafa de mel',
  cooked_beef: 'Bife', beef: 'Carne crua', cooked_porkchop: 'Costeleta de porco cozida', porkchop: 'Costeleta de porco crua',
  cooked_chicken: 'Frango assado', chicken: 'Frango cru', cooked_mutton: 'Carneiro assado', mutton: 'Carneiro cru',
  cod: 'Bacalhau cru', cooked_cod: 'Bacalhau assado', salmon: 'Salmão cru', cooked_salmon: 'Salmão assado',
  dried_kelp: 'Alga seca', kelp: 'Alga', sugar_cane: 'Cana-de-açúcar', cactus: 'Cacto', bamboo: 'Bambu',
  mushroom_stew: 'Ensopado de cogumelos', bowl: 'Tigela', paper: 'Papel', book: 'Livro', bucket: 'Balde',
  water_bucket: 'Balde de água', torch: 'Tocha', chest: 'Baú', crafting_table: 'Mesa de trabalho', furnace: 'Fornalha',
  compass: 'Bússola', clock: 'Relógio', name_tag: 'Etiqueta', saddle: 'Sela', lead: 'Laço', arrow: 'Flecha', bow: 'Arco',
  shield: 'Escudo', iron_sword: 'Espada de ferro', diamond_sword: 'Espada de diamante', iron_pickaxe: 'Picareta de ferro',
  diamond_pickaxe: 'Picareta de diamante', totem_of_undying: 'Totem da imortalidade', planks: 'Tábuas (qualquer madeira)',
  logs: 'Troncos (qualquer madeira)',
};

/**
 * Nome legível de uma referência do plano: item/bloco criado (pelo nome dado),
 * item vanilla (nome em português) ou tag.
 */
export function refName(ref, custom = {}) {
  const r = String(ref || '');
  if (!r) return '?';
  if (r.startsWith('#')) return PT_NAMES[r.replace(/^#(minecraft:)?/, '')] || r;
  if (r.startsWith('minecraft:')) {
    const id = r.slice(10);
    return PT_NAMES[id] || id.replace(/_/g, ' ');
  }
  const own = [...(custom.items || []), ...(custom.blocks || [])].find((x) => x.id === r);
  return own ? own.name : r;
}
