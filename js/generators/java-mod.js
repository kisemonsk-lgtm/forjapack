/**
 * Esqueleto de mod Java para o loader escolhido (Forge, NeoForge ou Fabric).
 *
 * No Java, blocos novos só existem com mod. O ForjaPack gera a pasta src/ completa
 * (código de registro, blockstates, modelos, texturas, traduções, loot tables, tags e
 * receitas) para ser colocada por cima do MDK/template OFICIAL da versão escolhida,
 * que já traz o Gradle certo. Assim não há versões de plugin "chutadas".
 */
import { compareVersions } from '../data/bedrock-data.js';
import { javaFlags } from './java.js';
import { blockRenderMethod } from './textures.js';

const json = (obj) => `${JSON.stringify(obj, null, 2)}\n`;

const SOUND = {
  stone: 'STONE', ore: 'STONE', bricks: 'STONE', metal: 'METAL', crystal: 'AMETHYST', planks: 'WOOD',
  log: 'WOOD', leaves: 'GRASS', lamp: 'GLASS', glass: 'GLASS', sand: 'SAND', wool: 'WOOL',
};
const TOOL_TAG = { planks: 'axe', log: 'axe', leaves: 'hoe', sand: 'shovel', wool: null, glass: null, lamp: 'pickaxe' };

function className(name) {
  const base = String(name || 'Pack')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .split(' ').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('');
  const cls = /^[A-Za-z]/.test(base) ? base : `Pack${base}`;
  return (cls || 'ForjaPack').slice(0, 40);
}

const CONST = (id) => id.toUpperCase();

/**
 * @returns {{files:object, modid:string, className:string}|null}
 */
export function generateModSkeleton({ pack, custom, assets, version, loader, ns, packFormat }) {
  const blocks = assets.blocks;
  if (!blocks.length) return null;
  const f = javaFlags(version);
  const ge = (v) => compareVersions(version, v) >= 0;
  const modid = ns;
  const cls = className(pack.name);
  const pkg = `com.forjapack.${ns.replace(/_/g, '')}`;
  const pkgPath = pkg.replace(/\./g, '/');
  const res = 'src/main/resources';
  const files = {};
  const singular = f.singular;

  /* ------------------------------- recursos ------------------------------ */
  const langEn = {};
  blocks.forEach(({ block, texture }) => {
    const renderMethod = blockRenderMethod(block.style);
    files[`${res}/assets/${modid}/textures/block/${block.id}.png`] = texture.toPNG();
    files[`${res}/assets/${modid}/blockstates/${block.id}.json`] = json({ variants: { '': { model: `${modid}:block/${block.id}` } } });
    const model = { parent: 'minecraft:block/cube_all', textures: { all: `${modid}:block/${block.id}` } };
    if (renderMethod !== 'opaque' && loader !== 'fabric') model.render_type = renderMethod === 'blend' ? 'minecraft:translucent' : 'minecraft:cutout';
    files[`${res}/assets/${modid}/models/block/${block.id}.json`] = json(model);
    files[`${res}/assets/${modid}/models/item/${block.id}.json`] = json({ parent: `${modid}:block/${block.id}` });
    if (f.itemModel) files[`${res}/assets/${modid}/items/${block.id}.json`] = json({ model: { type: 'minecraft:model', model: `${modid}:block/${block.id}` } });
    langEn[`block.${modid}.${block.id}`] = block.name;
    const drop = block.drops_item && block.drops_item.startsWith('minecraft:') ? block.drops_item : `${modid}:${block.id}`;
    files[`${res}/data/${modid}/${singular ? 'loot_table' : 'loot_tables'}/blocks/${block.id}.json`] = json({
      type: 'minecraft:block',
      pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: drop }], conditions: [{ condition: 'minecraft:survives_explosion' }] }],
    });
  });
  files[`${res}/assets/${modid}/lang/en_us.json`] = json(langEn);
  files[`${res}/assets/${modid}/lang/pt_br.json`] = json(langEn);

  // Ferramenta certa para quebrar cada bloco (tags "mineable" existem desde o 1.17).
  if (ge('1.17')) {
    const tools = {};
    blocks.forEach(({ block }) => {
      const tool = TOOL_TAG[block.style] === undefined ? 'pickaxe' : TOOL_TAG[block.style];
      if (tool) (tools[tool] = tools[tool] || []).push(`${modid}:${block.id}`);
    });
    Object.entries(tools).forEach(([tool, values]) => {
      files[`${res}/data/minecraft/tags/${singular ? 'block' : 'blocks'}/mineable/${tool}.json`] = json({ replace: false, values });
    });
  }

  // Receitas dos blocos (só com ingredientes vanilla).
  const blockIds = new Set(blocks.map((b) => b.block.id));
  let n = 0;
  custom.recipes.filter((r) => !r.removed && blockIds.has(r.result)).forEach((r) => {
    const refs = [...(r.ingredients || []), ...Object.values(r.key || {}), r.input].filter(Boolean);
    if (!refs.every((x) => x.startsWith('minecraft:') || x.startsWith('#'))) return;
    n += 1;
    const ing = (ref) => {
      if (ref.startsWith('#')) {
        const t = ref.slice(1).includes(':') ? ref.slice(1) : `minecraft:${ref.slice(1)}`;
        return f.stringIngredients ? `#${t}` : { tag: t };
      }
      return f.stringIngredients ? ref : { item: ref };
    };
    const id = `${modid}:${r.result}`;
    const result = f.components ? { id, count: r.count } : { item: id, count: r.count };
    let body;
    if (r.type === 'shaped') {
      const key = {};
      Object.entries(r.key).forEach(([s, ref]) => { key[s] = ing(ref); });
      body = { type: 'minecraft:crafting_shaped', pattern: r.pattern, key, result };
    } else if (r.type === 'shapeless') {
      body = { type: 'minecraft:crafting_shapeless', ingredients: r.ingredients.map(ing), result };
    } else {
      body = { type: 'minecraft:smelting', ingredient: ing(r.input), result: f.components ? { id } : id, experience: 0.2, cookingtime: 200 };
    }
    files[`${res}/data/${modid}/${singular ? 'recipe' : 'recipes'}/bloco_${n}.json`] = json(body);
  });

  /* -------------------------------- código ------------------------------- */
  if (loader === 'fabric') {
    files[`src/main/java/${pkgPath}/${cls}.java`] = fabricCode({ pkg, cls, modid, blocks, ge });
    files[`${res}/fabric.mod.json`] = json({
      schemaVersion: 1,
      id: modid,
      version: '1.0.0',
      name: pack.name,
      description: `Blocos do pack ${pack.name} (gerado pelo ForjaPack).`,
      authors: [pack.author || 'ForjaPack'],
      license: 'MIT',
      environment: '*',
      entrypoints: { main: [`${pkg}.${cls}`] },
      depends: { fabricloader: '*', minecraft: version, java: '*', 'fabric-api': '*' },
    });
  } else {
    const neo = loader === 'neoforge';
    files[`src/main/java/${pkgPath}/${cls}.java`] = neo
      ? neoforgeCode({ pkg, cls, modid, blocks, ge })
      : forgeCode({ pkg, cls, modid, blocks, ge });
    const tomlName = neo && ge('1.20.5') ? 'neoforge.mods.toml' : 'mods.toml';
    files[`${res}/META-INF/${tomlName}`] = modsToml({ modid, pack, neo, version });
  }
  const fmt = packFormat?.resource || [15, 0];
  const mcmeta = { description: `${pack.name} — recursos do mod`, pack_format: fmt[0] };
  if (f.newMcmeta) { mcmeta.min_format = fmt; mcmeta.max_format = fmt; }
  files[`${res}/pack.mcmeta`] = json({ pack: mcmeta });
  files['gradle.properties.exemplo'] = [
    '# Copie estes valores para o gradle.properties do MDK/template oficial',
    `mod_id=${modid}`,
    `mod_name=${pack.name}`,
    'mod_version=1.0.0',
    `mod_group_id=${pkg}`,
    `minecraft_version=${version}`,
    '',
  ].join('\n');
  files['LEIA-ME-MOD.md'] = modReadme({ pack, modid, cls, pkg, version, loader });
  return { files, modid, className: cls };
}

function props(block, { ge, fabric }) {
  const parts = [];
  const sound = SOUND[block.style] || 'STONE';
  if (fabric) {
    parts.push(ge('1.20') ? 'AbstractBlock.Settings.create()' : 'AbstractBlock.Settings.of(Material.STONE)');
    parts.push(`.strength(${block.hardness.toFixed(1)}f)`);
    parts.push(`.sounds(BlockSoundGroup.${sound})`);
    if (block.light) parts.push(`.luminance(state -> ${block.light})`);
    if (['glass', 'leaves'].includes(block.style)) parts.push('.nonOpaque()');
  } else {
    parts.push(ge('1.20') ? 'BlockBehaviour.Properties.of()' : 'BlockBehaviour.Properties.of(Material.STONE)');
    parts.push(`.strength(${block.hardness.toFixed(1)}f)`);
    parts.push(`.sound(SoundType.${sound})`);
    if (block.light) parts.push(`.lightLevel(state -> ${block.light})`);
    if (['glass', 'leaves'].includes(block.style)) parts.push('.noOcclusion()');
    if (!['wool', 'glass', 'leaves'].includes(block.style) && ge('1.17')) parts.push('.requiresCorrectToolForDrops()');
  }
  return parts.join('');
}

function forgeCode({ pkg, cls, modid, blocks, ge }) {
  const modern = ge('1.21.2');
  const tabsEvent = ge('1.19.3'); // antes disso a aba criativa vai nas propriedades do item
  const rl = ge('1.21') ? 'ResourceLocation.fromNamespaceAndPath(MODID, "%s")' : 'new ResourceLocation(MODID, "%s")';
  const reg = blocks.map(({ block }) => {
    const p = props(block, { ge });
    const blockProps = modern ? `${p}.setId(ResourceKey.create(Registries.BLOCK, ${rl.replace('%s', block.id)}))` : p;
    let itemProps = 'new Item.Properties()';
    if (modern) itemProps = `new Item.Properties().setId(ResourceKey.create(Registries.ITEM, ${rl.replace('%s', block.id)})).useBlockDescriptionPrefix()`;
    else if (!tabsEvent) itemProps = 'new Item.Properties().tab(CreativeModeTab.TAB_BUILDING_BLOCKS)';
    return `    // ${block.name}
    public static final RegistryObject<Block> ${CONST(block.id)} = BLOCKS.register("${block.id}",
            () -> new Block(${blockProps}));
    public static final RegistryObject<Item> ${CONST(block.id)}_ITEM = ITEMS.register("${block.id}",
            () -> new BlockItem(${CONST(block.id)}.get(), ${itemProps}));`;
  }).join('\n\n');
  const imports = [
    modern ? 'import net.minecraft.core.registries.Registries;' : '',
    modern ? 'import net.minecraft.resources.ResourceKey;' : '',
    modern ? 'import net.minecraft.resources.ResourceLocation;' : '',
    'import net.minecraft.world.item.BlockItem;',
    tabsEvent ? 'import net.minecraft.world.item.CreativeModeTabs;' : 'import net.minecraft.world.item.CreativeModeTab;',
    'import net.minecraft.world.item.Item;',
    'import net.minecraft.world.level.block.Block;',
    'import net.minecraft.world.level.block.SoundType;',
    'import net.minecraft.world.level.block.state.BlockBehaviour;',
    ge('1.20') ? '' : 'import net.minecraft.world.level.material.Material;',
    tabsEvent ? 'import net.minecraftforge.event.BuildCreativeModeTabContentsEvent;' : '',
    'import net.minecraftforge.eventbus.api.IEventBus;',
    'import net.minecraftforge.fml.common.Mod;',
    'import net.minecraftforge.fml.javafmlmod.FMLJavaModLoadingContext;',
    'import net.minecraftforge.registries.DeferredRegister;',
    'import net.minecraftforge.registries.ForgeRegistries;',
    'import net.minecraftforge.registries.RegistryObject;',
  ].filter(Boolean).join('\n');
  const ctor = ge('1.21')
    ? `    public ${cls}(FMLJavaModLoadingContext context) {
        IEventBus modBus = context.getModEventBus();`
    : `    public ${cls}() {
        IEventBus modBus = FMLJavaModLoadingContext.get().getModEventBus();`;
  const creative = tabsEvent ? `

    /** Coloca os blocos na aba "Blocos de construção" do modo criativo. */
    private void addCreative(BuildCreativeModeTabContentsEvent event) {
        if (event.getTabKey() == CreativeModeTabs.BUILDING_BLOCKS) {
${blocks.map(({ block }) => `            event.accept(${CONST(block.id)}_ITEM);`).join('\n')}
        }
    }` : '';
  return `package ${pkg};

${imports}

/**
 * Mod "${cls}" — blocos do pack gerados pelo ForjaPack (Forge).
 * Coloque esta pasta src/ por cima do MDK oficial do Forge para a sua versão.
 */
@Mod(${cls}.MODID)
public class ${cls} {
    public static final String MODID = "${modid}";

    public static final DeferredRegister<Block> BLOCKS = DeferredRegister.create(ForgeRegistries.BLOCKS, MODID);
    public static final DeferredRegister<Item> ITEMS = DeferredRegister.create(ForgeRegistries.ITEMS, MODID);

${reg}

${ctor}
        BLOCKS.register(modBus);
        ITEMS.register(modBus);${tabsEvent ? '\n        modBus.addListener(this::addCreative);' : ''}
    }${creative}
}
`;
}

function neoforgeCode({ pkg, cls, modid, blocks }) {
  const reg = blocks.map(({ block }) => `    // ${block.name}
    public static final DeferredBlock<Block> ${CONST(block.id)} = BLOCKS.registerSimpleBlock("${block.id}",
            ${props(block, { ge: () => true })});
    public static final DeferredItem<BlockItem> ${CONST(block.id)}_ITEM = ITEMS.registerSimpleBlockItem("${block.id}", ${CONST(block.id)});`).join('\n\n');
  return `package ${pkg};

import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.CreativeModeTabs;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.SoundType;
import net.minecraft.world.level.block.state.BlockBehaviour;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.ModContainer;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.event.BuildCreativeModeTabContentsEvent;
import net.neoforged.neoforge.registries.DeferredBlock;
import net.neoforged.neoforge.registries.DeferredItem;
import net.neoforged.neoforge.registries.DeferredRegister;

/**
 * Mod "${cls}" — blocos do pack gerados pelo ForjaPack (NeoForge).
 * Coloque esta pasta src/ por cima do template oficial do NeoForge para a sua versão.
 */
@Mod(${cls}.MODID)
public class ${cls} {
    public static final String MODID = "${modid}";

    public static final DeferredRegister.Blocks BLOCKS = DeferredRegister.createBlocks(MODID);
    public static final DeferredRegister.Items ITEMS = DeferredRegister.createItems(MODID);

${reg}

    public ${cls}(IEventBus modBus, ModContainer container) {
        BLOCKS.register(modBus);
        ITEMS.register(modBus);
        modBus.addListener(this::addCreative);
    }

    /** Coloca os blocos na aba "Blocos de construção" do modo criativo. */
    private void addCreative(BuildCreativeModeTabContentsEvent event) {
        if (event.getTabKey() == CreativeModeTabs.BUILDING_BLOCKS) {
${blocks.map(({ block }) => `            event.accept(${CONST(block.id)}_ITEM);`).join('\n')}
        }
    }
}
`;
}

function fabricCode({ pkg, cls, modid, blocks, ge }) {
  const modern = ge('1.21.2');
  const newRegistries = ge('1.19.3');
  const idOf = ge('1.21') ? 'Identifier.of(MODID, name)' : 'new Identifier(MODID, name)';
  const reg = blocks.map(({ block }) => `    // ${block.name}
    public static final Block ${CONST(block.id)} = registerBlock("${block.id}",
            ${props(block, { ge, fabric: true })});`).join('\n\n');
  let blockReg;
  if (modern) {
    blockReg = `        Identifier id = ${idOf};
        Block block = new Block(settings.registryKey(RegistryKey.of(RegistryKeys.BLOCK, id)));
        Registry.register(Registries.BLOCK, id, block);
        Registry.register(Registries.ITEM, id, new BlockItem(block, new Item.Settings().registryKey(RegistryKey.of(RegistryKeys.ITEM, id)).useBlockPrefixedTranslationKey()));
        return block;`;
  } else if (newRegistries) {
    blockReg = `        Identifier id = ${idOf};
        Block block = Registry.register(Registries.BLOCK, id, new Block(settings));
        Registry.register(Registries.ITEM, id, new BlockItem(block, new Item.Settings()));
        return block;`;
  } else {
    blockReg = `        Identifier id = ${idOf};
        Block block = Registry.register(Registry.BLOCK, id, new Block(settings));
        Registry.register(Registry.ITEM, id, new BlockItem(block, new Item.Settings().group(ItemGroup.BUILDING_BLOCKS)));
        return block;`;
  }
  const imports = [
    'import net.fabricmc.api.ModInitializer;',
    newRegistries ? 'import net.fabricmc.fabric.api.itemgroup.v1.ItemGroupEvents;' : '',
    'import net.minecraft.block.AbstractBlock;',
    'import net.minecraft.block.Block;',
    ge('1.20') ? '' : 'import net.minecraft.block.Material;',
    'import net.minecraft.item.BlockItem;',
    'import net.minecraft.item.Item;',
    newRegistries ? 'import net.minecraft.item.ItemGroups;' : 'import net.minecraft.item.ItemGroup;',
    newRegistries ? 'import net.minecraft.registry.Registries;' : '',
    newRegistries ? 'import net.minecraft.registry.Registry;' : 'import net.minecraft.util.registry.Registry;',
    modern ? 'import net.minecraft.registry.RegistryKey;' : '',
    modern ? 'import net.minecraft.registry.RegistryKeys;' : '',
    'import net.minecraft.sound.BlockSoundGroup;',
    'import net.minecraft.util.Identifier;',
  ].filter(Boolean).join('\n');
  const init = newRegistries
    ? `        // Coloca os blocos na aba "Blocos de construção" do modo criativo.
        ItemGroupEvents.modifyEntriesEvent(ItemGroups.BUILDING_BLOCKS).register(entries -> {
${blocks.map(({ block }) => `            entries.add(${CONST(block.id)});`).join('\n')}
        });`
    : '        // Os blocos já foram registrados nos campos estáticos acima.';
  return `package ${pkg};

${imports}

/**
 * Mod "${cls}" — blocos do pack gerados pelo ForjaPack (Fabric, nomes Yarn).
 * Coloque esta pasta src/ por cima do template oficial do Fabric para a sua versão.
 */
public class ${cls} implements ModInitializer {
    public static final String MODID = "${modid}";

${reg}

    private static Block registerBlock(String name, AbstractBlock.Settings settings) {
${blockReg}
    }

    @Override
    public void onInitialize() {
${init}
    }
}
`;
}

function modsToml({ modid, pack, neo, version }) {
  const loaderDep = neo ? 'neoforge' : 'forge';
  return `# Gerado pelo ForjaPack — ajuste as faixas de versão se o MDK pedir.
modLoader="javafml"
loaderVersion="[1,)"
license="MIT"

[[mods]]
modId="${modid}"
version="1.0.0"
displayName="${String(pack.name).replace(/"/g, '')}"
authors="${String(pack.author || 'ForjaPack').replace(/"/g, '')}"
description='''Blocos do pack ${String(pack.name).replace(/'/g, '')}, gerados pelo ForjaPack.'''

[[dependencies.${modid}]]
modId="${loaderDep}"
${neo ? 'type="required"' : 'mandatory=true'}
versionRange="[0,)"
ordering="NONE"
side="BOTH"

[[dependencies.${modid}]]
modId="minecraft"
${neo ? 'type="required"' : 'mandatory=true'}
versionRange="[${version}]"
ordering="NONE"
side="BOTH"
`;
}

function modReadme({ pack, modid, cls, pkg, version, loader }) {
  const mdk = {
    forge: 'Forge: https://files.minecraftforge.net/ → escolha a versão ' + version + ' → "Mdk"',
    neoforge: 'NeoForge: https://neoforged.net/ → "Getting Started" → gerador de projeto (MDK) para ' + version,
    fabric: 'Fabric: https://fabricmc.net/develop/template/ → versão ' + version,
  }[loader];
  return `# Esqueleto de mod — ${pack.name}

No Minecraft Java, **blocos novos só existem com mod**. Este esqueleto traz tudo o que é
específico do seu pack (código de registro, modelos, texturas, traduções, tabelas de saque,
tags e receitas). O que falta é o "motor" de build, que vem do MDK/template oficial.

## Como compilar

1. Instale o **Java JDK** indicado pelo MDK (21 para 1.20.5+, 17 para 1.18–1.20.4).
2. Baixe o MDK/template oficial:
   - ${mdk}
3. Copie a pasta \`src/\` deste esqueleto por cima da pasta \`src/\` do MDK
   (apague antes o código de exemplo do MDK).
4. No \`gradle.properties\` do MDK, use os valores de \`gradle.properties.exemplo\`
   (principalmente \`mod_id=${modid}\` e \`mod_group_id=${pkg}\`).
5. Rode \`./gradlew build\` (Windows: \`gradlew.bat build\`).
6. O mod fica em \`build/libs/\`. Coloque o .jar na pasta \`mods\` da instância.

## Conteúdo

- Classe principal: \`${pkg}.${cls}\`
- Loader: ${loader} · Minecraft ${version}
- O código segue a API mais comum para esta versão; se o MDK reclamar de algum nome
  (as APIs mudam entre versões), ajuste só a linha indicada pelo compilador.
`;
}
