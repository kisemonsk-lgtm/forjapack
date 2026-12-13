/**
 * Nomes em português das opções do conteúdo criado do zero (usados nos formulários e listas).
 */
export const ITEM_KIND_PT = {
  material: 'Material', food: 'Comida', weapon: 'Arma', tool: 'Ferramenta', magic: 'Item mágico', armor: 'Armadura',
};

export const ITEM_STYLE_PT = {
  ingot: 'Barra', gem: 'Gema', sword: 'Espada', dagger: 'Adaga', hammer: 'Martelo', pickaxe: 'Picareta', axe: 'Machado',
  staff: 'Cajado', orb: 'Orbe', scale: 'Escama', crystal: 'Cristal', dust: 'Pó', coin: 'Moeda', key: 'Chave', ring: 'Anel',
  scroll: 'Pergaminho', potion: 'Poção', gear: 'Engrenagem', fur: 'Pele', bread: 'Pão', bread_roll: 'Pãozinho', sweet: 'Doce',
  pie: 'Torta', bowl: 'Tigela', can: 'Lata', box: 'Caixa', meat: 'Carne', fruit: 'Fruta', feather: 'Pena', book: 'Livro',
};

export const BLOCK_STYLE_PT = {
  ore: 'Minério', bricks: 'Tijolos', stone: 'Pedra', metal: 'Metal', crystal: 'Cristal', planks: 'Tábuas', log: 'Tronco',
  leaves: 'Folhas', lamp: 'Lâmpada', glass: 'Vidro', sand: 'Areia', wool: 'Lã',
};

export const MOB_MODEL_PT = { quadruped: 'Quadrúpede', biped: 'Bípede', dragon: 'Dragão', blob: 'Gosma', bird: 'Ave' };
export const BEHAVIOR_PT = { hostile: 'Hostil (ataca)', neutral: 'Neutro (revida)', passive: 'Pacífico' };
export const SIZE_PT = { small: 'Pequeno', medium: 'Médio', large: 'Grande' };
export const SPAWN_PT = {
  overworld: 'Superfície', caves: 'Cavernas', nether: 'Nether', end: 'The End', none: 'Não aparece sozinho (só ovo/comando)',
};

export const LOADER_DESC = {
  forge: 'O clássico, com mais mods antigos.',
  neoforge: 'Sucessor do Forge, forte nas versões novas.',
  fabric: 'Leve e rápido, atualiza primeiro.',
};

/** <option>s a partir de um mapa {valor: rótulo}. */
export function optionsHtml(map, selected, esc) {
  return Object.entries(map).map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(selected) ? 'selected' : ''}>${esc(l)}</option>`).join('');
}
