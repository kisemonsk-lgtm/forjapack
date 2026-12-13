/**
 * Monta o conjunto de "assets" do conteúdo criado do zero, comum às duas edições:
 * texturas dos itens, blocos e criaturas, modelos 3D e ícone do pack.
 *
 * Texturas editadas pelo usuário (editor de pixels) substituem as geradas.
 */
import { PixelImage } from './png.js';
import { itemTexture, blockTexture, entityTexture, guideTexture, packIcon } from './textures.js';
import { buildMobModel } from './models.js';

/** Chaves usadas para guardar texturas editadas em pack.textures. */
export const textureKey = {
  item: (id) => `item:${id}`,
  block: (id) => `block:${id}`,
  entity: (id) => `entity:${id}`,
  guide: () => 'item:guia',
};

function withOverride(overrides, key, generated) {
  const o = overrides?.[key] ? PixelImage.deserialize(overrides[key]) : null;
  if (o && o.width === generated.width && o.height === generated.height) return { image: o, edited: true };
  return { image: generated, edited: false };
}

/**
 * @param {object} custom plano.custom (já sanitizado)
 * @param {object} [overrides] pack.textures
 */
export function buildAssets(custom, overrides = {}, edition = 'java') {
  const items = custom.items.filter((x) => !x.removed).map((item) => {
    const key = textureKey.item(item.id);
    const { image, edited } = withOverride(overrides, key, itemTexture(item));
    return { item, key, texture: image, edited };
  });
  const blocks = custom.blocks.filter((x) => !x.removed).map((block) => {
    const key = textureKey.block(block.id);
    const { image, edited } = withOverride(overrides, key, blockTexture(block));
    return { block, key, texture: image, edited };
  });
  const mobs = custom.mobs.filter((x) => !x.removed).map((mob) => {
    const model = buildMobModel(mob);
    const key = textureKey.entity(mob.id);
    const { image, edited } = withOverride(overrides, key, entityTexture(mob, model));
    return { mob, key, model, texture: image, edited };
  });
  const guide = withOverride(overrides, textureKey.guide(), guideTexture()).image;
  const feature = items.find((x) => x.item.kind === 'magic' || x.item.kind === 'weapon') || items[0];
  const icon = packIcon(feature ? feature.texture : null, edition);
  return { items, blocks, mobs, guide, icon };
}
