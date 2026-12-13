/**
 * Conflitos conhecidos entre mods (por slug do Modrinth).
 * Além desta lista, o ForjaPack respeita as dependências do tipo "incompatible"
 * declaradas pelos próprios autores no Modrinth/CurseForge.
 */

/** Pares que quebram o jogo se estiverem juntos. */
export const HARD_CONFLICTS = [
  { a: 'sodium', b: 'embeddium', reason: 'Sodium e Embeddium substituem o mesmo motor de renderização e não funcionam juntos.' },
  { a: 'sodium', b: 'rubidium', reason: 'Sodium e Rubidium substituem o mesmo motor de renderização.' },
  { a: 'embeddium', b: 'rubidium', reason: 'Embeddium e Rubidium são versões do mesmo mod.' },
  { a: 'iris', b: 'oculus', reason: 'Iris e Oculus carregam shaders do mesmo jeito; use só um.' },
  { a: 'create', b: 'create-fabric', reason: 'São duas versões do mesmo mod Create.' },
  { a: 'better-combat', b: 'epic-fight', reason: 'Os dois mudam totalmente o sistema de combate.' },
  { a: 'lithium', b: 'canary', reason: 'Canary é a versão do Lithium para Forge; use só um.' },
  { a: 'lithium', b: 'radium', reason: 'Radium é uma versão antiga do Lithium; use só um.' },
  { a: 'c2me-fabric', b: 'modernfix', reason: 'C2ME e ModernFix podem travar a geração de mundo juntos em algumas versões.' , soft: true },
];

/** Grupos de mods com a mesma função: só o primeiro do pack fica ativo. */
export const FUNCTION_GROUPS = [
  { name: 'visualizador de receitas', slugs: ['jei', 'emi', 'rei'] },
  { name: 'minimapa', slugs: ['xaeros-minimap', 'journeymap'] },
  { name: 'renderização (FPS)', slugs: ['sodium', 'embeddium', 'rubidium'] },
  { name: 'carregador de shaders', slugs: ['iris', 'oculus'] },
  { name: 'pacote de shaders', slugs: ['complementary-reimagined', 'bsl-shaders', 'makeup-ultra-fast-shaders', 'complementary-unbound'] },
];
