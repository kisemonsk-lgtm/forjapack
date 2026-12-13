/**
 * Gera o scripts/main.js do behavior pack (Script API do Bedrock).
 *
 * O script:
 *  - dá vida aos itens mágicos (cura, raio, bola de fogo...) com tempo de recarga;
 *  - dá boas-vindas e o kit inicial na primeira entrada do jogador;
 *  - abre o "Guia do pack" (menu com @minecraft/server-ui) ao usar o livro-guia.
 *
 * Só usa APIs estáveis presentes tanto no @minecraft/server 1.x quanto no 2.x.
 */
import { ABILITIES } from '../data/themes.js';
import { refName } from '../data/vanilla.js';

/** Recarga (segundos) de cada habilidade. */
export const ABILITY_COOLDOWN = {
  cura: 8, velocidade: 10, visao_noturna: 5, raio: 6, bola_de_fogo: 2, salto: 8, forca: 12, resistencia: 12,
};

const SPAWN_PT = { overworld: 'Superfície', caves: 'Cavernas', nether: 'Nether', end: 'The End', none: 'Só pelo ovo' };
const BEHAVIOR_PT = { hostile: '§cHostil§r', neutral: '§6Neutra§r', passive: '§aPacífica§r' };

/** Descreve uma receita em texto para o guia (ex.: "3x Barra de ferro + 1x Graveto"). */
export function recipeText(r, custom) {
  const name = (ref) => refName(ref, custom);
  let ingredients;
  if (r.type === 'shaped') {
    const counts = {};
    r.pattern.join('').split('').forEach((ch) => { if (ch !== ' ') counts[ch] = (counts[ch] || 0) + 1; });
    ingredients = Object.entries(counts).map(([sym, n]) => `${n}x ${name(r.key[sym])}`).join(' + ');
  } else if (r.type === 'shapeless') {
    const counts = {};
    r.ingredients.forEach((ref) => { counts[ref] = (counts[ref] || 0) + 1; });
    ingredients = Object.entries(counts).map(([ref, n]) => `${n}x ${name(ref)}`).join(' + ');
  } else {
    ingredients = `${name(r.input)} na fornalha`;
  }
  return `${name(r.result)}${r.count > 1 ? ` (x${r.count})` : ''}: ${ingredients}`;
}

export function bedrockScript({ custom, ns, hasUi, name, pack }) {
  const magic = {};
  custom.items.filter((i) => i.kind === 'magic' && i.ability !== 'none').forEach((i) => {
    magic[`${ns}:${i.id}`] = { ability: i.ability, cooldown: ABILITY_COOLDOWN[i.ability] || 3, name: i.name };
  });
  const kit = (custom.starter_kit || []).filter((id) => custom.items.some((i) => i.id === id)).map((id) => `${ns}:${id}`);
  const sections = [];
  if (custom.items.length) {
    sections.push({
      title: 'Itens',
      body: custom.items.map((i) => `§l${i.name}§r${i.description ? ` — ${i.description}` : ''}${i.kind === 'magic' ? `\n  §dHabilidade: ${ABILITIES[i.ability]} (recarga ${ABILITY_COOLDOWN[i.ability] || 3}s)§r` : ''}${i.kind === 'weapon' ? `\n  §7Dano: ${i.damage}§r` : ''}${i.kind === 'food' ? `\n  §7Fome: +${i.nutrition}§r` : ''}`).join('\n\n'),
    });
  }
  if (custom.blocks.length) {
    sections.push({
      title: 'Blocos',
      body: custom.blocks.map((b) => `§l${b.name}§r${b.light ? ` — emite luz ${b.light}` : ''}`).join('\n'),
    });
  }
  if (custom.mobs.length) {
    sections.push({
      title: 'Criaturas',
      body: custom.mobs.map((m) => `§l${m.name}§r — ${BEHAVIOR_PT[m.behavior]}, vida ${m.health}${m.damage ? `, dano ${m.damage}` : ''}\n  §7Onde aparece: ${SPAWN_PT[m.spawn]}${m.flying ? ' (voa)' : ''}§r`).join('\n\n'),
    });
  }
  const recipes = (custom.recipes || []).filter((r) => !r.removed);
  if (recipes.length) {
    sections.push({ title: 'Receitas', body: recipes.map((r) => `• ${recipeText(r, custom)}`).join('\n') });
  }
  sections.push({
    title: 'Como usar',
    body: [
      'Os itens mágicos funcionam com o botão de usar (clique direito / tocar e segurar).',
      'As criaturas novas aparecem sozinhas no mundo e também têm ovo no inventário criativo.',
      'Perdeu este guia? Faça outro com 1 livro + 1 graveto.',
      pack.description ? `\n§7Pedido original: ${pack.description.slice(0, 300)}§r` : '',
    ].join('\n'),
  });

  const data = {
    NS: ns,
    PACK_NAME: name,
    WELCOME: custom.welcome_message || `Bem-vindo ao ${name}!`,
    KIT_TAG: `${ns}_kit`,
    STARTER_KIT: kit,
    GUIDE_ITEM: hasUi ? `${ns}:guia` : '',
    MAGIC: magic,
    SECTIONS: sections,
  };
  const consts = Object.entries(data).map(([k, v]) => `const ${k} = ${JSON.stringify(v, null, 2)};`).join('\n');

  return `/*
 * Script do addon "${name.replace(/\*\//g, '')}" — gerado pelo ForjaPack.
 * Usa só APIs estáveis do @minecraft/server${hasUi ? ' e do @minecraft/server-ui' : ''}: não precisa de experimentos.
 * Pode editar à vontade: os dados do pack estão nas constantes abaixo.
 */
import { world, system, ItemStack } from '@minecraft/server';
${hasUi ? "import { ActionFormData } from '@minecraft/server-ui';\n" : ''}
${consts}

/** Último uso de cada item mágico por jogador (para a recarga). */
const cooldowns = new Map();

function say(player, msg) {
  try { player.sendMessage(msg); } catch (e) { /* jogador saiu */ }
}

function actionBar(player, msg) {
  try { player.onScreenDisplay.setActionBar(msg); } catch (e) { /* sem HUD */ }
}

function sound(player, id) {
  try { player.playSound(id); } catch (e) { /* som indisponível */ }
}

function particle(player, id) {
  try {
    const l = player.location;
    player.dimension.spawnParticle(id, { x: l.x, y: l.y + 1.2, z: l.z });
  } catch (e) { /* partícula indisponível */ }
}

function effect(player, id, seconds, amplifier) {
  try {
    player.addEffect(id, Math.round(seconds * 20), { amplifier, showParticles: true });
  } catch (e) {
    console.warn(\`[\${PACK_NAME}] efeito \${id}: \${e}\`);
  }
}

/** Ponto à frente do jogador, na direção em que ele olha. */
function ahead(player, distance) {
  const d = player.getViewDirection();
  const l = player.location;
  return { x: l.x + d.x * distance, y: l.y + 1.5 + d.y * distance, z: l.z + d.z * distance };
}

const ABILITY_RUN = {
  cura(p) {
    effect(p, 'instant_health', 1, 1);
    effect(p, 'regeneration', 5, 0);
    particle(p, 'minecraft:heart_particle');
    sound(p, 'random.levelup');
  },
  velocidade(p) {
    effect(p, 'speed', 12, 1);
    sound(p, 'mob.evocation_illager.cast_spell');
  },
  visao_noturna(p) {
    effect(p, 'night_vision', 60, 0);
    sound(p, 'random.orb');
  },
  raio(p) {
    const target = ahead(p, 8);
    target.y = p.location.y;
    p.dimension.spawnEntity('minecraft:lightning_bolt', target);
  },
  bola_de_fogo(p) {
    const d = p.getViewDirection();
    const ball = p.dimension.spawnEntity('minecraft:small_fireball', ahead(p, 1.8));
    sound(p, 'mob.blaze.shoot');
    try {
      const proj = ball.getComponent('minecraft:projectile');
      if (proj) {
        proj.owner = p;
        proj.shoot({ x: d.x * 1.6, y: d.y * 1.6, z: d.z * 1.6 });
        return;
      }
    } catch (e) { /* versões antigas: usa impulso */ }
    try { ball.applyImpulse({ x: d.x * 1.6, y: d.y * 1.6, z: d.z * 1.6 }); } catch (e) { /* ignora */ }
  },
  salto(p) {
    effect(p, 'jump_boost', 10, 3);
    effect(p, 'slow_falling', 12, 0);
    sound(p, 'mob.rabbit.hop');
  },
  forca(p) {
    effect(p, 'strength', 15, 1);
    sound(p, 'mob.ravager.roar');
  },
  resistencia(p) {
    effect(p, 'resistance', 15, 1);
    sound(p, 'armor.equip_iron');
  },
};

world.afterEvents.itemUse.subscribe((ev) => {
  const player = ev.source;
  const item = ev.itemStack;
  if (!player || !item || player.typeId !== 'minecraft:player') return;
${hasUi ? `  if (item.typeId === GUIDE_ITEM) {
    openGuide(player);
    return;
  }
` : ''}  const magic = MAGIC[item.typeId];
  if (!magic) return;
  const key = \`\${player.id}|\${item.typeId}\`;
  const now = Date.now();
  const readyAt = cooldowns.get(key) || 0;
  if (readyAt > now) {
    actionBar(player, \`§7\${magic.name}: recarregando (\${Math.ceil((readyAt - now) / 1000)}s)\`);
    return;
  }
  cooldowns.set(key, now + magic.cooldown * 1000);
  try {
    ABILITY_RUN[magic.ability](player);
    actionBar(player, \`§d\${magic.name}!\`);
  } catch (e) {
    console.warn(\`[\${PACK_NAME}] habilidade \${magic.ability}: \${e}\`);
  }
});

world.afterEvents.playerSpawn.subscribe((ev) => {
  if (!ev.initialSpawn) return;
  const player = ev.player;
  system.runTimeout(() => {
    try {
      say(player, \`§a[\${PACK_NAME}]§r \${WELCOME}\`);
      if (player.hasTag(KIT_TAG)) return;
      const inv = player.getComponent('minecraft:inventory');
      const container = inv && inv.container;
      if (!container) return;
      for (const id of STARTER_KIT) container.addItem(new ItemStack(id, 1));
      if (GUIDE_ITEM) container.addItem(new ItemStack(GUIDE_ITEM, 1));
      player.addTag(KIT_TAG);
      if (STARTER_KIT.length || GUIDE_ITEM) {
        say(player, GUIDE_ITEM ? '§7Você recebeu o kit inicial e o guia do pack (use o livro para abrir o menu).' : '§7Você recebeu o kit inicial.');
      }
    } catch (e) {
      console.warn(\`[\${PACK_NAME}] boas-vindas: \${e}\`);
    }
  }, 60);
});
${hasUi ? `
/** Mostra um formulário; se o jogador estiver ocupado (ex.: chat aberto), tenta de novo. */
function show(player, form, onSelect, tries = 0) {
  form.show(player).then((res) => {
    if (res.canceled) {
      if (res.cancelationReason === 'UserBusy' && tries < 10) {
        system.runTimeout(() => show(player, form, onSelect, tries + 1), 10);
      }
      return;
    }
    onSelect(res.selection);
  }).catch((e) => console.warn(\`[\${PACK_NAME}] guia: \${e}\`));
}

function openGuide(player) {
  const form = new ActionFormData()
    .title(PACK_NAME)
    .body('Escolha uma seção para ver o que este addon adiciona.');
  for (const s of SECTIONS) form.button(s.title);
  form.button('§cFechar');
  show(player, form, (i) => {
    if (i !== undefined && i < SECTIONS.length) openSection(player, i);
  });
}

function openSection(player, i) {
  const s = SECTIONS[i];
  const form = new ActionFormData().title(s.title).body(s.body).button('« Voltar');
  show(player, form, () => openGuide(player));
}
` : ''}`;
}
