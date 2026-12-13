/**
 * Temas usados pelo planejador automático (quando não há chave de IA configurada).
 * Cada tema tem palavras-chave (em português e inglês, sem acentos), buscas para o
 * Modrinth, mods conhecidos (slugs verificados no Modrinth em dez/2026) e conteúdo
 * que o ForjaPack cria do zero.
 *
 * Formato do conteúdo criado (o mesmo que a IA devolve):
 *   item:  { id, name, kind: material|food|weapon|tool|magic|armor, style, color, secondary_color,
 *            description, nutrition?, damage?, durability?, ability?, glint? }
 *   block: { id, name, style, color, secondary_color, hardness, light, drops_item }
 *   mob:   { id, name, model: quadruped|biped|dragon|blob|bird, behavior: hostile|neutral|passive,
 *            health, damage, speed, color, secondary_color, flying, size: small|medium|large,
 *            spawn: overworld|nether|end|caves|none, drops: [{item,min,max}] }
 *   recipe:{ result, count, type: shaped|shapeless|smelting, pattern, key:[{symbol,item}],
 *            ingredients, input, bedrockOnly? }
 * Ingredientes começando com "minecraft:" ou "#minecraft:" são vanilla; os outros são itens do pack.
 */

export const THEMES = [
  {
    id: 'medieval', label: 'Medieval', emoji: '🏰',
    keywords: ['medieval', 'castelo', 'castelos', 'cavaleiro', 'cavaleiros', 'reino', 'reinos', 'idade media', 'rei', 'rainha', 'knight', 'castle', 'kingdom', 'feudal', 'vila medieval', 'muralha'],
    queries: ['medieval', 'castle', 'structures village'],
    categories: ['adventure', 'worldgen'],
    slugs: ['towns-and-towers', 'medieval-buildings-end-edition', 'yungs-better-strongholds'],
    custom: {
      items: [
        { id: 'steel_ingot', name: 'Lingote de Aço', kind: 'material', style: 'ingot', color: '#9aa5ad', secondary_color: '#5b6873', description: 'Aço forjado pelos ferreiros do reino.' },
        { id: 'knight_sword', name: 'Espada do Cavaleiro', kind: 'weapon', style: 'sword', color: '#c3ccd2', secondary_color: '#7a4b24', description: 'Lâmina de aço com punho de couro.', damage: 7, durability: 900 },
        { id: 'tavern_stew', name: 'Ensopado da Taverna', kind: 'food', style: 'bowl', color: '#a0522d', secondary_color: '#6b4a2b', description: 'Receita secreta do taverneiro.', nutrition: 8 },
      ],
      blocks: [
        { id: 'castle_bricks', name: 'Tijolos de Castelo', style: 'bricks', color: '#8a8f94', secondary_color: '#5e6469', hardness: 2.5, light: 0, drops_item: '' },
      ],
      mobs: [],
      recipes: [
        { result: 'steel_ingot', count: 1, type: 'smelting', input: 'minecraft:iron_ingot' },
        { result: 'castle_bricks', count: 4, type: 'shaped', pattern: ['SS', 'SS'], key: [{ symbol: 'S', item: 'minecraft:cobblestone' }] },
        { result: 'knight_sword', count: 1, type: 'shaped', pattern: [' I ', ' I ', ' S '], key: [{ symbol: 'I', item: 'minecraft:iron_ingot' }, { symbol: 'S', item: 'minecraft:leather' }] },
        { result: 'knight_sword', count: 1, type: 'shaped', pattern: [' A ', ' A ', ' S '], key: [{ symbol: 'A', item: 'steel_ingot' }, { symbol: 'S', item: 'minecraft:stick' }], bedrockOnly: true },
        { result: 'tavern_stew', count: 1, type: 'shapeless', ingredients: ['minecraft:bowl', 'minecraft:cooked_beef', 'minecraft:carrot', 'minecraft:potato'] },
      ],
    },
  },
  {
    id: 'dragoes', label: 'Dragões', emoji: '🐉',
    keywords: ['dragao', 'dragoes', 'dragon', 'dragons', 'wyvern', 'serpe', 'drakes', 'draco'],
    queries: ['dragon', 'dragons mobs'],
    categories: ['mobs'],
    slugs: ['ice-and-fire-dragons', 'dragon-mounts-legacy'],
    custom: {
      items: [
        { id: 'dragon_scale', name: 'Escama de Dragão', kind: 'material', style: 'scale', color: '#c0392b', secondary_color: '#6e1a12', description: 'Dura como pedra, quente ao toque.' },
        { id: 'dragon_sword', name: 'Espada Dracônica', kind: 'weapon', style: 'sword', color: '#e74c3c', secondary_color: '#2c1b14', description: 'Forjada com escamas de dragão.', damage: 9, durability: 1600 },
        { id: 'dragon_heart', name: 'Coração de Dragão', kind: 'magic', style: 'orb', color: '#ff7a1a', secondary_color: '#8e2a07', description: 'Clique com o botão direito para lançar fogo.', ability: 'bola_de_fogo', glint: true },
      ],
      blocks: [],
      mobs: [
        { id: 'young_dragon', name: 'Dragão Jovem', model: 'dragon', behavior: 'hostile', health: 60, damage: 8, speed: 0.28, color: '#b03a2e', secondary_color: '#f5b041', flying: false, size: 'large', spawn: 'overworld', drops: [{ item: 'dragon_scale', min: 1, max: 3 }] },
      ],
      recipes: [
        { result: 'dragon_sword', count: 1, type: 'shaped', pattern: [' M ', ' D ', ' B '], key: [{ symbol: 'M', item: 'minecraft:magma_cream' }, { symbol: 'D', item: 'minecraft:diamond' }, { symbol: 'B', item: 'minecraft:blaze_rod' }] },
        { result: 'dragon_sword', count: 1, type: 'shaped', pattern: [' S ', ' S ', ' B '], key: [{ symbol: 'S', item: 'dragon_scale' }, { symbol: 'B', item: 'minecraft:blaze_rod' }], bedrockOnly: true },
        { result: 'dragon_heart', count: 1, type: 'shaped', pattern: ['MBM', 'BDB', 'MBM'], key: [{ symbol: 'M', item: 'minecraft:magma_cream' }, { symbol: 'B', item: 'minecraft:blaze_powder' }, { symbol: 'D', item: 'minecraft:diamond' }] },
      ],
    },
  },
  {
    id: 'magia', label: 'Magia', emoji: '✨',
    keywords: ['magia', 'magico', 'magica', 'feitico', 'feiticos', 'bruxa', 'bruxo', 'mago', 'magos', 'mana', 'encantamento', 'arcano', 'runas', 'magic', 'wizard', 'spell', 'spells', 'sorcery', 'alquimia'],
    queries: ['magic', 'spells'],
    categories: ['magic'],
    slugs: ['irons-spells-n-spellbooks', 'ars-nouveau', 'wizards', 'spell-engine'],
    custom: {
      items: [
        { id: 'mana_crystal', name: 'Cristal de Mana', kind: 'material', style: 'gem', color: '#8e44ad', secondary_color: '#3c1361', description: 'Pulsa com energia arcana.' },
        { id: 'storm_wand', name: 'Varinha da Tempestade', kind: 'magic', style: 'staff', color: '#5dade2', secondary_color: '#6b4a2b', description: 'Clique com o botão direito para invocar um raio.', ability: 'raio', glint: true },
        { id: 'healing_staff', name: 'Cajado da Cura', kind: 'magic', style: 'staff', color: '#58d68d', secondary_color: '#6b4a2b', description: 'Clique com o botão direito para se curar.', ability: 'cura', glint: true },
      ],
      blocks: [
        { id: 'mana_crystal_ore', name: 'Minério de Cristal de Mana', style: 'ore', color: '#a569bd', secondary_color: '#7b7d7d', hardness: 3, light: 4, drops_item: 'mana_crystal' },
      ],
      mobs: [
        { id: 'arcane_wisp', name: 'Fogo-Fátuo Arcano', model: 'blob', behavior: 'neutral', health: 14, damage: 3, speed: 0.3, color: '#bb8fce', secondary_color: '#f4ecf7', flying: true, size: 'small', spawn: 'overworld', drops: [{ item: 'mana_crystal', min: 0, max: 1 }] },
      ],
      recipes: [
        { result: 'mana_crystal', count: 1, type: 'shapeless', ingredients: ['minecraft:lapis_lazuli', 'minecraft:glowstone_dust', 'minecraft:quartz'] },
        { result: 'storm_wand', count: 1, type: 'shaped', pattern: ['  G', ' S ', 'S  '], key: [{ symbol: 'G', item: 'minecraft:glowstone_dust' }, { symbol: 'S', item: 'minecraft:stick' }] },
        { result: 'healing_staff', count: 1, type: 'shaped', pattern: ['  A', ' S ', 'S  '], key: [{ symbol: 'A', item: 'minecraft:golden_apple' }, { symbol: 'S', item: 'minecraft:stick' }] },
        { result: 'storm_wand', count: 1, type: 'shaped', pattern: ['  M', ' S ', 'S  '], key: [{ symbol: 'M', item: 'mana_crystal' }, { symbol: 'S', item: 'minecraft:stick' }], bedrockOnly: true },
      ],
    },
  },
  {
    id: 'tecnologia', label: 'Tecnologia', emoji: '⚙️',
    keywords: ['tecnologia', 'tecnologico', 'maquina', 'maquinas', 'industria', 'industrial', 'automacao', 'automatizar', 'energia', 'eletricidade', 'fabrica', 'tech', 'technology', 'machines', 'factory', 'engenharia', 'create'],
    queries: ['technology', 'automation', 'machines'],
    categories: ['technology'],
    slugs: ['create', 'create-fabric', 'ae2', 'mekanism'],
    custom: {
      items: [
        { id: 'brass_gear', name: 'Engrenagem de Latão', kind: 'material', style: 'gear', color: '#d4ac0d', secondary_color: '#7d6608', description: 'Peça básica de qualquer máquina.' },
        { id: 'power_cell', name: 'Célula de Energia', kind: 'magic', style: 'potion', color: '#2ecc71', secondary_color: '#5b6873', description: 'Clique com o botão direito para ganhar velocidade.', ability: 'velocidade' },
      ],
      blocks: [
        { id: 'steel_block', name: 'Bloco de Aço Industrial', style: 'metal', color: '#7f8c8d', secondary_color: '#4d5656', hardness: 5, light: 0, drops_item: '' },
      ],
      mobs: [],
      recipes: [
        { result: 'brass_gear', count: 2, type: 'shaped', pattern: [' G ', 'GIG', ' G '], key: [{ symbol: 'G', item: 'minecraft:gold_nugget' }, { symbol: 'I', item: 'minecraft:iron_ingot' }] },
        { result: 'power_cell', count: 1, type: 'shaped', pattern: [' R ', 'RIR', ' R '], key: [{ symbol: 'R', item: 'minecraft:redstone' }, { symbol: 'I', item: 'minecraft:iron_ingot' }] },
        { result: 'steel_block', count: 1, type: 'shaped', pattern: ['III', 'III', 'III'], key: [{ symbol: 'I', item: 'minecraft:iron_ingot' }] },
      ],
    },
  },
  {
    id: 'aventura', label: 'Aventura e masmorras', emoji: '🗡️',
    keywords: ['aventura', 'aventuras', 'masmorra', 'masmorras', 'dungeon', 'dungeons', 'tesouro', 'tesouros', 'boss', 'bosses', 'chefe', 'chefes', 'rpg', 'adventure', 'loot', 'missao', 'missoes', 'quest'],
    queries: ['dungeons', 'bosses', 'adventure'],
    categories: ['adventure'],
    slugs: ['yungs-better-dungeons', 'when-dungeons-arise', 'bosses-of-mass-destruction', 'artifacts', 'yungs-better-mineshafts'],
    custom: {
      items: [
        { id: 'ancient_key', name: 'Chave Antiga', kind: 'material', style: 'key', color: '#d4ac0d', secondary_color: '#7d6608', description: 'Abre segredos esquecidos.' },
        { id: 'hero_amulet', name: 'Amuleto do Herói', kind: 'magic', style: 'ring', color: '#f1c40f', secondary_color: '#c0392b', description: 'Clique com o botão direito para ganhar força.', ability: 'forca', glint: true },
      ],
      blocks: [],
      mobs: [
        { id: 'crypt_guardian', name: 'Guardião da Cripta', model: 'biped', behavior: 'hostile', health: 40, damage: 6, speed: 0.25, color: '#7f8c8d', secondary_color: '#2c3e50', flying: false, size: 'medium', spawn: 'caves', drops: [{ item: 'ancient_key', min: 0, max: 1 }] },
      ],
      recipes: [
        { result: 'hero_amulet', count: 1, type: 'shaped', pattern: [' S ', 'GDG', ' G '], key: [{ symbol: 'S', item: 'minecraft:string' }, { symbol: 'G', item: 'minecraft:gold_ingot' }, { symbol: 'D', item: 'minecraft:diamond' }] },
      ],
    },
  },
  {
    id: 'exploracao', label: 'Exploração e biomas', emoji: '🌄',
    keywords: ['exploracao', 'explorar', 'bioma', 'biomas', 'mundo', 'terreno', 'paisagem', 'paisagens', 'natureza', 'floresta', 'florestas', 'montanha', 'montanhas', 'worldgen', 'biomes', 'exploration', 'terrain'],
    queries: ['biomes', 'world generation'],
    categories: ['worldgen'],
    slugs: ['terralith', 'tectonic', 'regions-unexplored', 'biomes-o-plenty'],
    custom: {
      items: [
        { id: 'explorer_map', name: 'Pergaminho do Explorador', kind: 'magic', style: 'scroll', color: '#f5deb3', secondary_color: '#8b5a2b', description: 'Clique com o botão direito para ver no escuro.', ability: 'visao_noturna' },
      ],
      blocks: [
        { id: 'glow_moss', name: 'Musgo Luminoso', style: 'leaves', color: '#58d68d', secondary_color: '#1e8449', hardness: 0.6, light: 10, drops_item: '' },
      ],
      mobs: [],
      recipes: [
        { result: 'explorer_map', count: 1, type: 'shapeless', ingredients: ['minecraft:paper', 'minecraft:compass', 'minecraft:glowstone_dust'] },
        { result: 'glow_moss', count: 4, type: 'shapeless', ingredients: ['minecraft:glowstone_dust', '#minecraft:logs'] },
      ],
    },
  },
  {
    id: 'terror', label: 'Terror', emoji: '👻',
    keywords: ['terror', 'horror', 'medo', 'assustador', 'assustadora', 'sombrio', 'sombria', 'escuridao', 'fantasma', 'fantasmas', 'assombrado', 'scary', 'creepy', 'spooky', 'cemiterio'],
    queries: ['horror', 'graveyard'],
    categories: ['mobs'],
    slugs: ['the-graveyard-fabric'],
    custom: {
      items: [
        { id: 'ectoplasm', name: 'Ectoplasma', kind: 'material', style: 'dust', color: '#a3e4d7', secondary_color: '#45b39d', description: 'Resto gosmento de uma assombração.' },
        { id: 'holy_lantern', name: 'Lanterna Sagrada', kind: 'magic', style: 'orb', color: '#f7dc6f', secondary_color: '#7d6608', description: 'Clique com o botão direito para ganhar resistência.', ability: 'resistencia', glint: true },
      ],
      blocks: [],
      mobs: [
        { id: 'haunt', name: 'Assombração', model: 'blob', behavior: 'hostile', health: 24, damage: 5, speed: 0.3, color: '#d5f5e3', secondary_color: '#1c2833', flying: true, size: 'medium', spawn: 'overworld', drops: [{ item: 'ectoplasm', min: 1, max: 2 }] },
      ],
      recipes: [
        { result: 'holy_lantern', count: 1, type: 'shaped', pattern: [' I ', 'IGI', ' I '], key: [{ symbol: 'I', item: 'minecraft:iron_nugget' }, { symbol: 'G', item: 'minecraft:glowstone_dust' }] },
      ],
    },
  },
  {
    id: 'zumbis', label: 'Apocalipse zumbi', emoji: '🧟',
    keywords: ['zumbi', 'zumbis', 'apocalipse', 'zombie', 'zombies', 'horda', 'hordas', 'pos apocaliptico', 'infectado', 'infeccao'],
    queries: ['zombie', 'apocalypse'],
    categories: ['mobs'],
    slugs: [],
    custom: {
      items: [
        { id: 'medkit', name: 'Kit Médico', kind: 'magic', style: 'box', color: '#ecf0f1', secondary_color: '#e74c3c', description: 'Clique com o botão direito para se curar.', ability: 'cura' },
        { id: 'canned_food', name: 'Comida Enlatada', kind: 'food', style: 'can', color: '#95a5a6', secondary_color: '#c0392b', description: 'Ainda dentro da validade. Talvez.', nutrition: 6 },
      ],
      blocks: [],
      mobs: [
        { id: 'armored_zombie', name: 'Zumbi Blindado', model: 'biped', behavior: 'hostile', health: 40, damage: 5, speed: 0.23, color: '#4a7c59', secondary_color: '#5d6d7e', flying: false, size: 'medium', spawn: 'overworld', drops: [{ item: 'canned_food', min: 0, max: 2 }] },
      ],
      recipes: [
        { result: 'medkit', count: 1, type: 'shaped', pattern: ['PRP', 'RAR', 'PRP'], key: [{ symbol: 'P', item: 'minecraft:paper' }, { symbol: 'R', item: 'minecraft:redstone' }, { symbol: 'A', item: 'minecraft:apple' }] },
        { result: 'canned_food', count: 2, type: 'shapeless', ingredients: ['minecraft:iron_nugget', 'minecraft:cooked_beef'] },
      ],
    },
  },
  {
    id: 'culinaria', label: 'Culinária e fazenda', emoji: '🍲',
    keywords: ['comida', 'comidas', 'culinaria', 'cozinha', 'cozinhar', 'fazenda', 'agricultura', 'plantacao', 'colheita', 'receitas', 'food', 'farm', 'farming', 'cooking', 'restaurante'],
    queries: ['food', 'farming', 'cooking'],
    categories: ['food'],
    slugs: ['farmers-delight', 'brewin-and-chewin', 'appleskin'],
    custom: {
      items: [
        { id: 'pao_de_queijo', name: 'Pão de Queijo', kind: 'food', style: 'bread_roll', color: '#f4d03f', secondary_color: '#b9770e', description: 'Quentinho, direto de Minas.', nutrition: 5 },
        { id: 'brigadeiro', name: 'Brigadeiro', kind: 'food', style: 'sweet', color: '#5d4037', secondary_color: '#3e2723', description: 'Não dá para comer só um.', nutrition: 3 },
        { id: 'berry_pie', name: 'Torta de Frutas Vermelhas', kind: 'food', style: 'pie', color: '#c0392b', secondary_color: '#d4a373', description: 'Doce e azedinha.', nutrition: 8 },
      ],
      blocks: [],
      mobs: [],
      recipes: [
        { result: 'pao_de_queijo', count: 4, type: 'shapeless', ingredients: ['minecraft:wheat', 'minecraft:milk_bucket', 'minecraft:egg'] },
        { result: 'brigadeiro', count: 6, type: 'shapeless', ingredients: ['minecraft:sugar', 'minecraft:cocoa_beans', 'minecraft:milk_bucket'] },
        { result: 'berry_pie', count: 1, type: 'shapeless', ingredients: ['minecraft:sweet_berries', 'minecraft:sweet_berries', 'minecraft:sugar', 'minecraft:egg', 'minecraft:wheat'] },
      ],
    },
  },
  {
    id: 'decoracao', label: 'Decoração e construção', emoji: '🪑',
    keywords: ['decoracao', 'decorar', 'moveis', 'movel', 'mobilia', 'casa', 'casas', 'construcao', 'construir', 'arquitetura', 'furniture', 'decor', 'decoration', 'building', 'build'],
    queries: ['furniture', 'decoration', 'building blocks'],
    categories: ['decoration'],
    slugs: ['supplementaries', 'handcrafted', 'another-furniture', 'chipped'],
    custom: {
      items: [],
      blocks: [
        { id: 'marble', name: 'Mármore', style: 'stone', color: '#ecf0f1', secondary_color: '#bdc3c7', hardness: 1.5, light: 0, drops_item: '' },
        { id: 'marble_bricks', name: 'Tijolos de Mármore', style: 'bricks', color: '#f2f3f4', secondary_color: '#ccd1d1', hardness: 1.5, light: 0, drops_item: '' },
        { id: 'paper_lamp', name: 'Luminária de Papel', style: 'lamp', color: '#fdebd0', secondary_color: '#ca6f1e', hardness: 0.5, light: 15, drops_item: '' },
      ],
      mobs: [],
      recipes: [
        { result: 'marble', count: 4, type: 'shaped', pattern: ['SQ', 'QS'], key: [{ symbol: 'S', item: 'minecraft:stone' }, { symbol: 'Q', item: 'minecraft:quartz' }] },
        { result: 'marble_bricks', count: 4, type: 'shaped', pattern: ['MM', 'MM'], key: [{ symbol: 'M', item: 'marble' }], bedrockOnly: true },
        { result: 'paper_lamp', count: 2, type: 'shaped', pattern: ['PPP', 'PTP', 'PPP'], key: [{ symbol: 'P', item: 'minecraft:paper' }, { symbol: 'T', item: 'minecraft:torch' }] },
      ],
    },
  },
  {
    id: 'piratas', label: 'Piratas e oceano', emoji: '🏴‍☠️',
    keywords: ['pirata', 'piratas', 'navio', 'navios', 'oceano', 'oceanos', 'mar', 'mares', 'barco', 'barcos', 'ilha', 'ilhas', 'pirate', 'pirates', 'ship', 'ships', 'ocean', 'sea', 'naval'],
    queries: ['ships', 'ocean', 'pirates'],
    categories: ['adventure'],
    slugs: ['small-ships'],
    custom: {
      items: [
        { id: 'pirate_coin', name: 'Dobrão Pirata', kind: 'material', style: 'coin', color: '#f1c40f', secondary_color: '#9a7d0a', description: 'Moeda de ouro de um tesouro perdido.' },
        { id: 'cutlass', name: 'Sabre Pirata', kind: 'weapon', style: 'sword', color: '#d5d8dc', secondary_color: '#b7950b', description: 'Curvo, rápido e afiado.', damage: 6, durability: 700 },
      ],
      blocks: [],
      mobs: [
        { id: 'skeleton_pirate', name: 'Pirata Esqueleto', model: 'biped', behavior: 'hostile', health: 26, damage: 4, speed: 0.27, color: '#e5e7e9', secondary_color: '#922b21', flying: false, size: 'medium', spawn: 'overworld', drops: [{ item: 'pirate_coin', min: 1, max: 4 }] },
      ],
      recipes: [
        { result: 'cutlass', count: 1, type: 'shaped', pattern: ['  I', ' I ', 'G  '], key: [{ symbol: 'I', item: 'minecraft:iron_ingot' }, { symbol: 'G', item: 'minecraft:gold_ingot' }] },
        { result: 'minecraft:gold_ingot', count: 1, type: 'shapeless', ingredients: ['pirate_coin', 'pirate_coin', 'pirate_coin'], bedrockOnly: true },
      ],
    },
  },
  {
    id: 'animais', label: 'Animais e criaturas', emoji: '🦫',
    keywords: ['animal', 'animais', 'criatura', 'criaturas', 'bicho', 'bichos', 'fauna', 'pet', 'pets', 'mascote', 'animals', 'creatures', 'wildlife', 'capivara', 'tucano'],
    queries: ['animals', 'creatures'],
    categories: ['mobs'],
    slugs: ['naturalist', 'friends-and-foes', 'alexs-mobs'],
    custom: {
      items: [
        { id: 'capybara_fur', name: 'Pelo de Capivara', kind: 'material', style: 'fur', color: '#a0785a', secondary_color: '#6e4b3a', description: 'Macio e muito tranquilo.' },
      ],
      blocks: [],
      mobs: [
        { id: 'capybara', name: 'Capivara', model: 'quadruped', behavior: 'passive', health: 14, damage: 0, speed: 0.22, color: '#8d6748', secondary_color: '#5d4330', flying: false, size: 'medium', spawn: 'overworld', drops: [{ item: 'capybara_fur', min: 1, max: 2 }] },
        { id: 'toucan', name: 'Tucano', model: 'bird', behavior: 'passive', health: 6, damage: 0, speed: 0.3, color: '#1c1c1c', secondary_color: '#f39c12', flying: true, size: 'small', spawn: 'overworld', drops: [{ item: 'minecraft:feather', min: 0, max: 2 }] },
      ],
      recipes: [
        { result: 'minecraft:leather', count: 1, type: 'shapeless', ingredients: ['capybara_fur', 'capybara_fur'], bedrockOnly: true },
      ],
    },
  },
  {
    id: 'combate', label: 'Armas e combate', emoji: '⚔️',
    keywords: ['arma', 'armas', 'espada', 'espadas', 'combate', 'luta', 'lutar', 'guerra', 'batalha', 'pvp', 'weapon', 'weapons', 'combat', 'sword', 'swords', 'battle'],
    queries: ['weapons', 'combat'],
    categories: ['equipment'],
    slugs: ['simply-swords', 'better-combat'],
    custom: {
      items: [
        { id: 'war_hammer', name: 'Martelo de Guerra', kind: 'weapon', style: 'hammer', color: '#909497', secondary_color: '#6e4b3a', description: 'Pesado e devastador.', damage: 9, durability: 1100 },
        { id: 'swift_dagger', name: 'Adaga Veloz', kind: 'weapon', style: 'dagger', color: '#d6eaf8', secondary_color: '#1b2631', description: 'Leve e rápida.', damage: 5, durability: 600 },
      ],
      blocks: [],
      mobs: [],
      recipes: [
        { result: 'war_hammer', count: 1, type: 'shaped', pattern: ['III', 'ISI', ' S '], key: [{ symbol: 'I', item: 'minecraft:iron_ingot' }, { symbol: 'S', item: 'minecraft:stick' }] },
        { result: 'swift_dagger', count: 1, type: 'shaped', pattern: ['I', 'S'], key: [{ symbol: 'I', item: 'minecraft:iron_ingot' }, { symbol: 'S', item: 'minecraft:stick' }] },
      ],
    },
  },
  {
    id: 'cavernas', label: 'Cavernas e mineração', emoji: '⛏️',
    keywords: ['caverna', 'cavernas', 'mineracao', 'minerar', 'minerio', 'minerios', 'mina', 'minas', 'subterraneo', 'cave', 'caves', 'mining', 'ore', 'ores', 'rubi', 'gemas'],
    queries: ['caves', 'ores'],
    categories: ['worldgen'],
    slugs: ['yungs-better-mineshafts', 'alexs-caves'],
    custom: {
      items: [
        { id: 'ruby', name: 'Rubi', kind: 'material', style: 'gem', color: '#e6194b', secondary_color: '#7b0d26', description: 'Uma gema rara das profundezas.' },
        { id: 'ruby_pickaxe', name: 'Picareta de Rubi', kind: 'tool', style: 'pickaxe', color: '#e6194b', secondary_color: '#6e4b3a', description: 'Minera rápido e dura bastante.', damage: 4, durability: 1300 },
      ],
      blocks: [
        { id: 'ruby_ore', name: 'Minério de Rubi', style: 'ore', color: '#e6194b', secondary_color: '#7b7d7d', hardness: 3, light: 0, drops_item: 'ruby' },
      ],
      mobs: [],
      recipes: [
        { result: 'ruby', count: 1, type: 'smelting', input: 'minecraft:redstone' },
        { result: 'ruby_pickaxe', count: 1, type: 'shaped', pattern: ['RRR', ' S ', ' S '], key: [{ symbol: 'R', item: 'minecraft:redstone' }, { symbol: 'S', item: 'minecraft:stick' }] },
        { result: 'ruby_pickaxe', count: 1, type: 'shaped', pattern: ['RRR', ' S ', ' S '], key: [{ symbol: 'R', item: 'ruby' }, { symbol: 'S', item: 'minecraft:stick' }], bedrockOnly: true },
      ],
    },
  },
  {
    id: 'espaco', label: 'Espaço', emoji: '🚀',
    keywords: ['espaco', 'espacial', 'planeta', 'planetas', 'lua', 'foguete', 'foguetes', 'astronauta', 'galaxia', 'estrelas', 'space', 'planet', 'rocket', 'moon'],
    queries: ['space', 'planets'],
    categories: ['technology'],
    slugs: ['ad-astra'],
    custom: {
      items: [
        { id: 'moon_crystal', name: 'Cristal Lunar', kind: 'material', style: 'crystal', color: '#aed6f1', secondary_color: '#2e86c1', description: 'Brilha com a luz das estrelas.' },
        { id: 'jetpack_fuel', name: 'Combustível de Mochila a Jato', kind: 'magic', style: 'potion', color: '#f39c12', secondary_color: '#5b6873', description: 'Clique com o botão direito para saltar alto.', ability: 'salto' },
      ],
      blocks: [
        { id: 'moon_rock', name: 'Rocha Lunar', style: 'stone', color: '#d0d3d4', secondary_color: '#979a9a', hardness: 2, light: 0, drops_item: '' },
      ],
      mobs: [],
      recipes: [
        { result: 'moon_crystal', count: 1, type: 'shapeless', ingredients: ['minecraft:quartz', 'minecraft:glowstone_dust', 'minecraft:ender_pearl'] },
        { result: 'jetpack_fuel', count: 2, type: 'shapeless', ingredients: ['minecraft:blaze_powder', 'minecraft:gunpowder', 'minecraft:feather'] },
        { result: 'moon_rock', count: 8, type: 'shaped', pattern: ['SSS', 'SQS', 'SSS'], key: [{ symbol: 'S', item: 'minecraft:stone' }, { symbol: 'Q', item: 'minecraft:quartz' }] },
      ],
    },
  },
  {
    id: 'sobrevivencia', label: 'Sobrevivência desafiadora', emoji: '🔥',
    keywords: ['sobrevivencia', 'sobreviver', 'survival', 'hardcore', 'dificil', 'desafio', 'desafiador', 'realista', 'realismo', 'estacoes', 'seasons'],
    queries: ['survival', 'seasons'],
    categories: ['game-mechanics'],
    slugs: ['serene-seasons', 'tough-as-nails', 'comforts'],
    custom: {
      items: [
        { id: 'trail_ration', name: 'Ração de Viagem', kind: 'food', style: 'bread', color: '#c9a66b', secondary_color: '#7e5109', description: 'Leve e nutritiva para longas jornadas.', nutrition: 7 },
      ],
      blocks: [],
      mobs: [],
      recipes: [
        { result: 'trail_ration', count: 3, type: 'shapeless', ingredients: ['minecraft:bread', 'minecraft:dried_kelp', 'minecraft:apple'] },
      ],
    },
  },
  {
    id: 'nether', label: 'Nether e End', emoji: '🌋',
    keywords: ['nether', 'inferno', 'end', 'fim', 'dimensao', 'dimensoes', 'lava', 'void'],
    queries: ['nether', 'end dimension'],
    categories: ['worldgen'],
    slugs: ['incendium', 'nullscape'],
    custom: {
      items: [
        { id: 'infernal_ember', name: 'Brasa Infernal', kind: 'material', style: 'dust', color: '#e67e22', secondary_color: '#78281f', description: 'Nunca se apaga.' },
      ],
      blocks: [
        { id: 'infernal_bricks', name: 'Tijolos Infernais', style: 'bricks', color: '#7b241c', secondary_color: '#4a1410', hardness: 2, light: 3, drops_item: '' },
      ],
      mobs: [],
      recipes: [
        { result: 'infernal_ember', count: 2, type: 'shapeless', ingredients: ['minecraft:blaze_powder', 'minecraft:magma_cream'] },
        { result: 'infernal_bricks', count: 4, type: 'shaped', pattern: ['NN', 'NN'], key: [{ symbol: 'N', item: 'minecraft:nether_brick' }] },
      ],
    },
  },
  {
    id: 'cobblemon', label: 'Criaturas colecionáveis', emoji: '🎒',
    keywords: ['pokemon', 'cobblemon', 'pixelmon', 'colecionar criaturas', 'capturar', 'treinador'],
    queries: ['cobblemon'],
    categories: ['mobs'],
    slugs: ['cobblemon'],
    custom: { items: [], blocks: [], mobs: [], recipes: [] },
  },
  {
    id: 'shaders', label: 'Visual e shaders', emoji: '🌅',
    keywords: ['shader', 'shaders', 'grafico', 'graficos', 'bonito', 'realista', 'visual', 'iluminacao', 'luzes', 'graphics', 'pretty'],
    queries: [],
    categories: [],
    slugs: [],
    custom: { items: [], blocks: [], mobs: [], recipes: [] },
  },
];

/** Tema usado quando nenhuma palavra-chave combina. */
export const GENERIC_THEME = {
  id: 'geral', label: 'Geral', emoji: '🧱',
  keywords: [], queries: ['adventure', 'quality of life'], categories: ['adventure'], slugs: [],
  custom: {
    items: [
      { id: 'forged_ingot', name: 'Lingote Forjado', kind: 'material', style: 'ingot', color: '#10b981', secondary_color: '#065f46', description: 'O material símbolo deste pack.' },
      { id: 'forged_sword', name: 'Espada Forjada', kind: 'weapon', style: 'sword', color: '#34d399', secondary_color: '#3d4750', description: 'Equilibrada e resistente.', damage: 7, durability: 1000 },
    ],
    blocks: [
      { id: 'forged_block', name: 'Bloco Forjado', style: 'metal', color: '#10b981', secondary_color: '#065f46', hardness: 4, light: 0, drops_item: '' },
    ],
    mobs: [],
    recipes: [
      { result: 'forged_ingot', count: 2, type: 'shapeless', ingredients: ['minecraft:iron_ingot', 'minecraft:emerald'] },
      { result: 'forged_sword', count: 1, type: 'shaped', pattern: [' E ', ' E ', ' S '], key: [{ symbol: 'E', item: 'minecraft:emerald' }, { symbol: 'S', item: 'minecraft:stick' }] },
      { result: 'forged_block', count: 1, type: 'shaped', pattern: ['FFF', 'FFF', 'FFF'], key: [{ symbol: 'F', item: 'forged_ingot' }], bedrockOnly: true },
    ],
  },
};

/** Mods de desempenho conhecidos por loader (usados quando o pack deve ser leve). */
export const PERFORMANCE_MODS = {
  fabric: ['sodium', 'lithium', 'ferrite-core', 'immediatelyfast', 'entityculling', 'modernfix', 'dynamic-fps'],
  forge: ['embeddium', 'ferrite-core', 'modernfix', 'entityculling', 'immediatelyfast'],
  neoforge: ['sodium', 'ferrite-core', 'modernfix', 'immediatelyfast', 'entityculling'],
};

/** Mods de qualidade de vida que entram em quase todo pack. */
export const ESSENTIAL_MODS = ['jei', 'appleskin', 'jade', 'xaeros-minimap', 'mouse-tweaks', 'controlling'];
/** Extras específicos do Fabric. */
export const FABRIC_EXTRAS = ['modmenu'];

/** Shaders: carregador de shader + pacote de shader. */
export const SHADER_SETUP = {
  fabric: { loaderMod: 'iris', pack: 'complementary-reimagined', light: 'makeup-ultra-fast-shaders' },
  neoforge: { loaderMod: 'iris', pack: 'complementary-reimagined', light: 'makeup-ultra-fast-shaders' },
  forge: { loaderMod: 'oculus', pack: 'complementary-reimagined', light: 'makeup-ultra-fast-shaders' },
};

/** Habilidades disponíveis para itens mágicos (implementadas no Java e no Bedrock). */
export const ABILITIES = {
  none: 'Nenhuma',
  cura: 'Cura instantânea',
  velocidade: 'Velocidade',
  visao_noturna: 'Visão noturna',
  raio: 'Invocar raio',
  bola_de_fogo: 'Bola de fogo',
  salto: 'Super salto',
  forca: 'Força',
  resistencia: 'Resistência',
};

export const ITEM_STYLES = ['ingot', 'gem', 'sword', 'dagger', 'hammer', 'pickaxe', 'axe', 'staff', 'orb', 'scale', 'crystal', 'dust', 'coin', 'key', 'ring', 'scroll', 'potion', 'gear', 'fur', 'bread', 'bread_roll', 'sweet', 'pie', 'bowl', 'can', 'box', 'meat', 'fruit', 'feather', 'book'];
export const BLOCK_STYLES = ['ore', 'bricks', 'stone', 'metal', 'crystal', 'planks', 'log', 'leaves', 'lamp', 'glass', 'sand', 'wool'];
export const MOB_MODELS = ['quadruped', 'biped', 'dragon', 'blob', 'bird'];
