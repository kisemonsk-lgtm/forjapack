/**
 * Miniaturas (data URL) das texturas do conteúdo criado, com cache.
 */
import { itemTexture, blockTexture, entityTexture } from '../generators/textures.js';
import { buildMobModel, cubeFaceRects } from '../generators/models.js';
import { PixelImage } from '../generators/png.js';
import { textureKey } from '../generators/assets.js';

const cache = new Map();

function cached(key, make) {
  if (cache.has(key)) return cache.get(key);
  const url = make();
  cache.set(key, url);
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  return url;
}

function override(pack, key) {
  const o = pack?.textures?.[key];
  return o ? PixelImage.deserialize(o) : null;
}

export function itemThumb(item, pack) {
  const o = override(pack, textureKey.item(item.id));
  if (o) return o.toDataURL();
  return cached(`i|${item.id}|${item.style}|${item.color}|${item.secondary_color}`, () => itemTexture(item).toDataURL());
}

export function blockThumb(block, pack) {
  const o = override(pack, textureKey.block(block.id));
  if (o) return o.toDataURL();
  return cached(`b|${block.id}|${block.style}|${block.color}|${block.secondary_color}`, () => blockTexture(block).toDataURL());
}

/** Miniatura da criatura: o "rosto" (frente da cabeça) ampliado. */
export function mobThumb(mob, pack) {
  return cached(`m|${mob.id}|${mob.model}|${mob.color}|${mob.secondary_color}|${mob.behavior}|${mob.flying}|${pack?.textures?.[textureKey.entity(mob.id)] ? pack.updatedAt : ''}`, () => {
    const model = buildMobModel(mob);
    const tex = override(pack, textureKey.entity(mob.id)) || entityTexture(mob, model);
    const head = model.bones.flatMap((b) => b.cubes).find((c) => c.face);
    if (!head) return tex.toDataURL();
    const [x0, y0, w, h] = cubeFaceRects(head).north.map((n) => Math.round(n));
    const out = new PixelImage(w, h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) out.set(x, y, tex.get(x0 + x, y0 + y));
    return out.toDataURL();
  });
}
