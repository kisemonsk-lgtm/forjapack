/**
 * LEIA-ME.txt que acompanha cada exportação: edição, versão, lista de mods/addons,
 * conteúdo criado e como instalar.
 */
import { effectiveCustom } from '../generators/index.js';
import { LOADER_NAMES } from '../services/planner.js';
import { ABILITIES } from '../data/themes.js';
import { recipeText } from '../generators/bedrock-script.js';
import { sourceLabel } from '../services/links.js';

const line = (ch = '=') => ch.repeat(64);

export function modsOf(pack) {
  return (pack.plan?.mods || []).filter((m) => m.status !== 'removed');
}

/** Mods que entram dentro do arquivo (licença permite) e os que vão só como link. */
export function splitByLicense(mods) {
  const inside = [];
  const linked = [];
  mods.forEach((m) => {
    if (m.source === 'modrinth' && m.license?.redistributable && m.version?.file?.url) inside.push(m);
    else linked.push(m);
  });
  return { inside, linked };
}

export function buildReadme(pack, build, { format, embedded = [], missing = [] } = {}) {
  const java = pack.edition === 'java';
  const mods = modsOf(pack);
  const custom = effectiveCustom(pack.plan?.custom || {});
  const L = [];
  L.push(line());
  L.push(`  ${pack.name}`);
  L.push('  Criado com o ForjaPack');
  L.push(line());
  L.push('');
  L.push(`Edição: ${java ? 'Minecraft Java' : 'Minecraft Bedrock (Windows, Android, iPhone, consoles)'}`);
  L.push(`Versão do jogo: ${java ? pack.version : `${build.version?.name || pack.version} (motor ${build.version?.engine || pack.version})`}`);
  if (java) L.push(`Loader: ${LOADER_NAMES[pack.loader] || pack.loader}${pack.loaderVersion ? ` ${pack.loaderVersion}` : ''}`);
  if (format) L.push(`Formato deste arquivo: ${format}`);
  L.push(`Gerado em: ${new Date().toLocaleString('pt-BR')}`);
  if (pack.description) {
    L.push('');
    L.push('Pedido original:');
    L.push(`  ${pack.description}`);
  }

  if (mods.length) {
    L.push('');
    L.push(line('-'));
    L.push(java ? `MODS (${mods.length})` : `ADDONS PRONTOS (${mods.length})`);
    L.push(line('-'));
    mods.forEach((m) => {
      const where = embedded.includes(m.key) ? '[incluído no arquivo]' : missing.includes(m.key) ? '[BAIXE MANUALMENTE]' : '';
      L.push(`- ${m.title} ${m.version?.versionNumber ? `(${m.version.versionNumber})` : ''} ${where}`.trim());
      L.push(`    ${m.reason || ''}`);
      L.push(`    ${m.source === 'link' ? 'Baixe em' : 'Fonte'}: ${sourceLabel(m)} · ${m.url}`);
      L.push(`    Licença: ${m.license?.label || 'desconhecida'}${m.dependencyOf?.length ? ` · dependência de ${m.dependencyOf.join(', ')}` : ''}`);
    });
    if (!java) {
      L.push('');
      L.push('Os addons prontos acima NÃO vão dentro do .mcaddon (são de outros autores):');
      L.push('baixe cada um pelo link (CurseForge, MCPEDL ou o site indicado), abra o arquivo');
      L.push('para importar no Minecraft e ative-o no mundo junto com o pack do ForjaPack.');
      L.push('No MCPEDL, use só o botão de download da própria página do addon.');
    }
    if (missing.length) {
      L.push('');
      L.push('Os mods marcados com [BAIXE MANUALMENTE] não permitem redistribuição, vieram de um');
      L.push('link que você colou ou o download falhou. Baixe cada um pelo link e coloque o arquivo');
      L.push('na pasta "mods" da instância.');
    }
  }

  const items = custom.items.filter((x) => !x.removed);
  const blocks = custom.blocks.filter((x) => !x.removed);
  const mobs = custom.mobs.filter((x) => !x.removed);
  if (items.length || blocks.length || mobs.length) {
    L.push('');
    L.push(line('-'));
    L.push('CONTEÚDO CRIADO DO ZERO');
    L.push(line('-'));
    items.forEach((i) => L.push(`- Item: ${i.name}${i.kind === 'magic' ? ` (habilidade: ${ABILITIES[i.ability]})` : ''}${i.description ? ` — ${i.description}` : ''}`));
    blocks.forEach((b) => L.push(`- Bloco: ${b.name}${java ? ' (no Java: vem no esqueleto de mod)' : ''}`));
    mobs.forEach((m) => L.push(`- Criatura: ${m.name} — vida ${m.health}${m.damage ? `, dano ${m.damage}` : ''}`));
    const recipes = custom.recipes.filter((r) => !r.removed && (!java || !r.bedrockOnly));
    if (recipes.length) {
      L.push('');
      L.push('Receitas:');
      recipes.forEach((r) => L.push(`- ${recipeText(r, custom)}`));
    }
  }

  if (java && build.commands?.length) {
    L.push('');
    L.push('Comandos úteis (com cheats/operador):');
    build.commands.forEach((c) => L.push(`  ${c}`));
    L.push('  /trigger fp_guia  → guia do pack (funciona sem cheats)');
  }

  L.push('');
  L.push(line('-'));
  L.push('COMO INSTALAR');
  L.push(line('-'));
  L.push(...(java ? javaInstall(pack, format) : bedrockInstall()));

  const notes = [...(pack.plan?.notes || []), ...(build.warnings || [])];
  if (notes.length) {
    L.push('');
    L.push(line('-'));
    L.push('OBSERVAÇÕES');
    L.push(line('-'));
    [...new Set(notes)].forEach((n) => L.push(`- ${n}`));
  }
  L.push('');
  L.push('Bom jogo!');
  return `${L.join('\r\n')}\r\n`;
}

function javaInstall(pack, format) {
  const loader = LOADER_NAMES[pack.loader] || pack.loader;
  const out = [];
  out.push('Jeito mais fácil (.mrpack — baixa tudo sozinho):');
  out.push('  1. Instale o Prism Launcher (prismlauncher.org) ou o Modrinth App (modrinth.com/app).');
  out.push('  2. Prism: "Adicionar instância" > "Importar" > escolha o arquivo .mrpack.');
  out.push('     Modrinth App: "+" > "Importar" (ou arraste o .mrpack para a janela).');
  out.push(`  3. O launcher instala o Minecraft ${pack.version}, o ${loader} e todos os mods.`);
  out.push('');
  out.push('CurseForge (.zip): no app do CurseForge, "Criar perfil personalizado" > "Importar".');
  out.push('Perfil do Prism/MultiMC (.zip): "Adicionar instância" > "Importar" > escolha o .zip.');
  out.push('');
  out.push('Datapack e resource pack criados pelo ForjaPack:');
  out.push('  - Já vêm dentro dos arquivos acima e carregam sozinhos com o mod Global Packs.');
  out.push('  - Sem o Global Packs: coloque o datapack na pasta "datapacks" do mundo');
  out.push('    (Criar mundo > Pacotes de dados > Abrir pasta) e o resource pack em');
  out.push('    Opções > Pacotes de recursos.');
  if (format && /mod/i.test(format)) {
    out.push('');
    out.push('Esqueleto de mod: veja LEIA-ME-MOD.md dentro da pasta do mod.');
  }
  return out;
}

function bedrockInstall() {
  return [
    'Windows (PC):',
    '  Dê dois cliques no arquivo .mcaddon. O Minecraft abre e importa os dois pacotes.',
    '',
    'Android:',
    '  1. Baixe o .mcaddon e toque nele pelo app "Arquivos" (ou pelo navegador).',
    '  2. Escolha abrir com o Minecraft. Aguarde "Importação concluída".',
    '  Se não abrir: renomeie para .zip, extraia e copie as pastas "BP" para',
    '  games/com.mojang/behavior_packs e "RP" para games/com.mojang/resource_packs.',
    '',
    'iPhone / iPad:',
    '  1. Baixe o .mcaddon pelo Safari; ele vai para o app Arquivos.',
    '  2. Toque no arquivo > Compartilhar > Minecraft.',
    '',
    'Depois de importar:',
    '  Crie (ou edite) um mundo > Pacotes de comportamento > Ativar o pack "BP".',
    '  O pack de recursos é ativado junto. Não precisa ligar experimentos.',
    '  No mundo, use o livro "Guia" para ver tudo o que o addon adiciona.',
  ];
}
