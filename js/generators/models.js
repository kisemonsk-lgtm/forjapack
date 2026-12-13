/**
 * Modelos 3D das criaturas.
 *
 * Os modelos são montados a partir de moldes (quadrúpede, bípede, dragão, gosma, pássaro)
 * em coordenadas do Bedrock (unidade = 1 pixel, Y para cima, frente virada para -Z).
 * Daqui saem:
 *  - o arquivo .geo.json do Bedrock,
 *  - as animações (andar, olhar, bater asas, quicar),
 *  - o arquivo .bbmodel para abrir e editar no Blockbench,
 *  - os dados usados pelo visualizador 3D (three.js).
 */

/* ------------------------------------------------------------------ */
/* Moldes                                                              */
/* ------------------------------------------------------------------ */

const c = (origin, size, role, extra = {}) => ({ origin, size, role, ...extra });

function quadruped() {
  return {
    bones: [
      { name: 'body', pivot: [0, 12, 0], cubes: [c([-5, 8, -8], [10, 8, 16], 'body')] },
      {
        name: 'head', pivot: [0, 14, -8], cubes: [
          c([-4, 11, -14], [8, 8, 6], 'head', { face: true }),
          c([-2, 11, -16], [4, 3, 2], 'snout'),
          c([-4, 19, -11], [2, 2, 1], 'accent'),
          c([2, 19, -11], [2, 2, 1], 'accent'),
        ],
      },
      { name: 'leg_fl', pivot: [3, 8, -5], cubes: [c([1, 0, -7], [4, 8, 4], 'leg')] },
      { name: 'leg_fr', pivot: [-3, 8, -5], cubes: [c([-5, 0, -7], [4, 8, 4], 'leg')] },
      { name: 'leg_bl', pivot: [3, 8, 6], cubes: [c([1, 0, 4], [4, 8, 4], 'leg')] },
      { name: 'leg_br', pivot: [-3, 8, 6], cubes: [c([-5, 0, 4], [4, 8, 4], 'leg')] },
      { name: 'tail', pivot: [0, 15, 8], cubes: [c([-1, 10, 8], [2, 5, 1], 'accent')] },
    ],
    anim: { legsA: ['leg_fl', 'leg_br'], legsB: ['leg_fr', 'leg_bl'], head: 'head' },
    box: { width: 0.9, height: 1.3 },
    wings: { y: 15, z: -6, len: 12, depth: 8, side: 5 },
  };
}

function biped() {
  return {
    bones: [
      { name: 'body', pivot: [0, 24, 0], cubes: [c([-4, 12, -2], [8, 12, 4], 'body')] },
      { name: 'head', pivot: [0, 24, 0], cubes: [c([-4, 24, -4], [8, 8, 8], 'head', { face: true })] },
      { name: 'arm_l', pivot: [5, 22, 0], cubes: [c([4, 12, -2], [4, 12, 4], 'limb')] },
      { name: 'arm_r', pivot: [-5, 22, 0], cubes: [c([-8, 12, -2], [4, 12, 4], 'limb')] },
      { name: 'leg_l', pivot: [2, 12, 0], cubes: [c([0, 0, -2], [4, 12, 4], 'leg')] },
      { name: 'leg_r', pivot: [-2, 12, 0], cubes: [c([-4, 0, -2], [4, 12, 4], 'leg')] },
    ],
    anim: { legsA: ['leg_l', 'arm_r'], legsB: ['leg_r', 'arm_l'], head: 'head' },
    box: { width: 0.6, height: 1.95 },
    backWings: true,
  };
}

function dragon() {
  return {
    bones: [
      { name: 'body', pivot: [0, 15, 0], cubes: [c([-6, 10, -10], [12, 10, 20], 'body')] },
      { name: 'neck', pivot: [0, 18, -10], cubes: [c([-3, 15, -16], [6, 6, 6], 'body')] },
      {
        name: 'head', parent: 'neck', pivot: [0, 19, -16], cubes: [
          c([-4, 15, -24], [8, 7, 8], 'head', { face: true }),
          c([-3, 15, -28], [6, 4, 4], 'snout'),
          c([-3, 22, -18], [1, 3, 2], 'horn'),
          c([2, 22, -18], [1, 3, 2], 'horn'),
        ],
      },
      { name: 'leg_fl', pivot: [4, 10, -6], cubes: [c([2, 0, -8], [4, 10, 4], 'leg')] },
      { name: 'leg_fr', pivot: [-4, 10, -6], cubes: [c([-6, 0, -8], [4, 10, 4], 'leg')] },
      { name: 'leg_bl', pivot: [4, 10, 6], cubes: [c([2, 0, 4], [4, 10, 4], 'leg')] },
      { name: 'leg_br', pivot: [-4, 10, 6], cubes: [c([-6, 0, 4], [4, 10, 4], 'leg')] },
      { name: 'tail', pivot: [0, 16, 10], cubes: [c([-2, 14, 10], [4, 4, 10], 'body')] },
      { name: 'tail2', parent: 'tail', pivot: [0, 16, 20], cubes: [c([-1, 15, 20], [2, 2, 8], 'accent')] },
      { name: 'wing_l', pivot: [6, 19, -4], cubes: [c([6, 19, -8], [18, 1, 12], 'wing')] },
      { name: 'wing_r', pivot: [-6, 19, -4], cubes: [c([-24, 19, -8], [18, 1, 12], 'wing')] },
    ],
    anim: { legsA: ['leg_fl', 'leg_br'], legsB: ['leg_fr', 'leg_bl'], head: 'head', flatWings: ['wing_l', 'wing_r'], tail: 'tail' },
    box: { width: 1.8, height: 1.7 },
  };
}

function blob() {
  return {
    bones: [
      {
        name: 'body', pivot: [0, 0, 0], cubes: [
          c([-6, 0, -6], [12, 12, 12], 'blob', { face: true }),
          c([-3, 12, -1], [1, 3, 1], 'accent'),
          c([2, 12, -1], [1, 3, 1], 'accent'),
        ],
      },
    ],
    anim: { bounce: 'body' },
    box: { width: 0.8, height: 0.8 },
    wings: { y: 7, z: -2, len: 6, depth: 4, side: 6 },
  };
}

function bird() {
  return {
    bones: [
      { name: 'body', pivot: [0, 6, 0], cubes: [c([-3, 3, -4], [6, 6, 8], 'body')] },
      {
        name: 'head', pivot: [0, 9, -4], cubes: [
          c([-2, 8, -8], [4, 5, 4], 'head', { face: true }),
          c([-1, 9, -10], [2, 2, 2], 'beak'),
        ],
      },
      { name: 'wing_l', pivot: [3, 8, 0], cubes: [c([3, 4, -3], [1, 4, 7], 'wing')] },
      { name: 'wing_r', pivot: [-3, 8, 0], cubes: [c([-4, 4, -3], [1, 4, 7], 'wing')] },
      { name: 'tail', pivot: [0, 6, 4], cubes: [c([-2, 5, 4], [4, 1, 4], 'wing')] },
      { name: 'leg_l', pivot: [1, 3, 0], cubes: [c([1, 0, -1], [1, 3, 1], 'beak')] },
      { name: 'leg_r', pivot: [-1, 3, 0], cubes: [c([-2, 0, -1], [1, 3, 1], 'beak')] },
    ],
    anim: { legsA: ['leg_l'], legsB: ['leg_r'], head: 'head', sideWings: ['wing_l', 'wing_r'] },
    box: { width: 0.5, height: 0.7 },
  };
}

const TEMPLATES = { quadruped, biped, dragon, blob, bird };
export const SIZE_SCALE = { small: 0.7, medium: 1, large: 1.6 };

/* ------------------------------------------------------------------ */
/* Montagem                                                            */
/* ------------------------------------------------------------------ */

/**
 * Monta o modelo de uma criatura.
 * @returns {{bones:Array, textureWidth:number, textureHeight:number, anim:object, box:{width:number,height:number}, kind:string}}
 */
export function buildMobModel(mob) {
  const kind = TEMPLATES[mob.model] ? mob.model : 'quadruped';
  const t = TEMPLATES[kind]();
  const bones = t.bones.map((b) => ({ ...b, cubes: b.cubes.map((cube) => ({ ...cube })) }));
  const anim = { ...t.anim };

  // Criaturas voadoras ganham asas (dragão e pássaro já têm).
  if (mob.flying && t.wings) {
    const w = t.wings;
    bones.push({ name: 'wing_l', pivot: [w.side, w.y, w.z + w.depth / 2], cubes: [c([w.side, w.y, w.z], [w.len, 1, w.depth], 'wing')] });
    bones.push({ name: 'wing_r', pivot: [-w.side, w.y, w.z + w.depth / 2], cubes: [c([-w.side - w.len, w.y, w.z], [w.len, 1, w.depth], 'wing')] });
    anim.flatWings = ['wing_l', 'wing_r'];
  } else if (mob.flying && t.backWings) {
    bones.push({ name: 'wing_l', pivot: [1, 22, 2], cubes: [c([1, 14, 2], [9, 10, 1], 'wing')] });
    bones.push({ name: 'wing_r', pivot: [-1, 22, 2], cubes: [c([-10, 14, 2], [9, 10, 1], 'wing')] });
    anim.backWings = ['wing_l', 'wing_r'];
  }

  const { width, height } = packUV(bones);
  return { kind, bones, textureWidth: width, textureHeight: height, anim, box: t.box };
}

/** Distribui os cubos na textura (box UV) em prateleiras. */
function packUV(bones) {
  const cubes = bones.flatMap((b) => b.cubes);
  const need = (cube) => {
    const [w, h, d] = cube.size;
    return { w: 2 * (d + w), h: d + h };
  };
  for (const size of [64, 128, 256]) {
    const order = [...cubes].sort((a, b) => need(b).h - need(a).h || need(b).w - need(a).w);
    let x = 0; let y = 0; let rowH = 0; let ok = true;
    for (const cube of order) {
      const n = need(cube);
      if (n.w > size) { ok = false; break; }
      if (x + n.w > size) { x = 0; y += rowH; rowH = 0; }
      if (y + n.h > size) { ok = false; break; }
      cube.uv = [x, y];
      x += n.w;
      rowH = Math.max(rowH, n.h);
    }
    if (ok) return { width: size, height: size };
  }
  throw new Error('Modelo grande demais para a textura.');
}

/**
 * Retângulos de cada face de um cubo na textura (layout box UV).
 * north = frente (onde fica o rosto). Retorna [x, y, largura, altura].
 */
export function cubeFaceRects(cube) {
  const [w, h, d] = cube.size;
  const [u, v] = cube.uv;
  return {
    up: [u + d, v, w, d],
    down: [u + d + w, v, w, d],
    east: [u, v + d, d, h],
    north: [u + d, v + d, w, h],
    west: [u + d + w, v + d, d, h],
    south: [u + 2 * d + w, v + d, w, h],
  };
}

/* ------------------------------------------------------------------ */
/* Bedrock                                                             */
/* ------------------------------------------------------------------ */

export function geometryId(ns, id) {
  return `geometry.${ns}.${id}`;
}

/** Arquivo models/entity/<id>.geo.json */
export function toBedrockGeometry(model, ns, id) {
  const maxDim = Math.max(...model.bones.flatMap((b) => b.cubes.flatMap((cube) => [
    Math.abs(cube.origin[0]), Math.abs(cube.origin[0] + cube.size[0]),
    Math.abs(cube.origin[2]), Math.abs(cube.origin[2] + cube.size[2]),
    cube.origin[1] + cube.size[1],
  ])));
  const blocks = Math.ceil((maxDim * 2) / 16) + 1;
  return {
    format_version: '1.12.0',
    'minecraft:geometry': [{
      description: {
        identifier: geometryId(ns, id),
        texture_width: model.textureWidth,
        texture_height: model.textureHeight,
        visible_bounds_width: blocks,
        visible_bounds_height: blocks,
        visible_bounds_offset: [0, blocks / 2, 0],
      },
      bones: model.bones.map((b) => {
        const bone = { name: b.name, pivot: b.pivot };
        if (b.parent) bone.parent = b.parent;
        if (b.rotation) bone.rotation = b.rotation;
        bone.cubes = b.cubes.map((cube) => ({ origin: cube.origin, size: cube.size, uv: cube.uv }));
        return bone;
      }),
    }],
  };
}

/** Arquivo animations/<id>.animation.json e a lista de animações usadas. */
export function toBedrockAnimations(model, ns, id) {
  const a = model.anim;
  const prefix = `animation.${ns}.${id}`;
  const animations = {};
  const used = {};
  const swing = (amp) => `math.cos(query.anim_time * 38.17) * ${amp.toFixed(1)}`;

  if (a.legsA || a.legsB) {
    const bones = {};
    (a.legsA || []).forEach((n) => { bones[n] = { rotation: [swing(40), 0, 0] }; });
    (a.legsB || []).forEach((n) => { bones[n] = { rotation: [swing(-40), 0, 0] }; });
    if (a.tail) bones[a.tail] = { rotation: [0, `math.sin(query.anim_time * 20) * 12.0`, 0] };
    animations[`${prefix}.walk`] = { loop: true, anim_time_update: 'query.modified_distance_moved', bones };
    used.walk = `${prefix}.walk`;
  }
  if (a.head) {
    animations[`${prefix}.look`] = { loop: true, bones: { [a.head]: { rotation: ['query.target_x_rotation', 'query.target_y_rotation', 0] } } };
    used.look = `${prefix}.look`;
  }
  if (a.flatWings) {
    const [l, r] = a.flatWings;
    animations[`${prefix}.flap`] = {
      loop: true,
      bones: {
        [l]: { rotation: [0, 0, 'math.sin(query.life_time * 540) * 28.0'] },
        [r]: { rotation: [0, 0, '-math.sin(query.life_time * 540) * 28.0'] },
      },
    };
    used.flap = `${prefix}.flap`;
  } else if (a.sideWings) {
    const [l, r] = a.sideWings;
    animations[`${prefix}.flap`] = {
      loop: true,
      bones: {
        [l]: { rotation: [0, 0, '-math.abs(math.sin(query.life_time * 720)) * 50.0'] },
        [r]: { rotation: [0, 0, 'math.abs(math.sin(query.life_time * 720)) * 50.0'] },
      },
    };
    used.flap = `${prefix}.flap`;
  } else if (a.backWings) {
    const [l, r] = a.backWings;
    animations[`${prefix}.flap`] = {
      loop: true,
      bones: {
        [l]: { rotation: [0, '-25.0 - math.sin(query.life_time * 540) * 20.0', 0] },
        [r]: { rotation: [0, '25.0 + math.sin(query.life_time * 540) * 20.0', 0] },
      },
    };
    used.flap = `${prefix}.flap`;
  }
  if (a.bounce) {
    animations[`${prefix}.bounce`] = {
      loop: true,
      anim_time_update: 'query.modified_distance_moved',
      bones: { [a.bounce]: { position: [0, 'math.abs(math.sin(query.anim_time * 30.0)) * 2.0', 0] } },
    };
    used.bounce = `${prefix}.bounce`;
  }
  return { file: { format_version: '1.8.0', animations }, used };
}

/* ------------------------------------------------------------------ */
/* Blockbench                                                          */
/* ------------------------------------------------------------------ */

function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Projeto do Blockbench (.bbmodel) no formato "Bedrock Model".
 * O Blockbench espelha o eixo X em relação ao arquivo do Bedrock.
 */
export function toBbmodel(model, { ns, id, name, textureDataUrl }) {
  const elements = [];
  const groups = {};
  model.bones.forEach((b) => {
    const group = {
      name: b.name,
      origin: [-b.pivot[0], b.pivot[1], b.pivot[2]],
      rotation: b.rotation ? [-b.rotation[0], -b.rotation[1], b.rotation[2]] : [0, 0, 0],
      color: 0,
      uuid: uuid(),
      export: true,
      mirror_uv: false,
      isOpen: true,
      locked: false,
      visibility: true,
      autouv: 0,
      children: [],
    };
    b.cubes.forEach((cube, i) => {
      const [ox, oy, oz] = cube.origin;
      const [w, h, d] = cube.size;
      const [u, v] = cube.uv;
      const el = {
        name: `${b.name}_${i + 1}`,
        box_uv: true,
        rescale: false,
        locked: false,
        render_order: 'default',
        allow_mirror_modeling: true,
        from: [-(ox + w), oy, oz],
        to: [-ox, oy + h, oz + d],
        autouv: 0,
        color: i % 8,
        origin: [-b.pivot[0], b.pivot[1], b.pivot[2]],
        uv_offset: [u, v],
        faces: {
          north: { uv: [u + d, v + d, u + d + w, v + d + h], texture: 0 },
          east: { uv: [u, v + d, u + d, v + d + h], texture: 0 },
          south: { uv: [u + 2 * d + w, v + d, u + 2 * d + 2 * w, v + d + h], texture: 0 },
          west: { uv: [u + d + w, v + d, u + 2 * d + w, v + d + h], texture: 0 },
          up: { uv: [u + d + w, v + d, u + d, v], texture: 0 },
          down: { uv: [u + d + 2 * w, v, u + d + w, v + d], texture: 0 },
        },
        type: 'cube',
        uuid: uuid(),
      };
      elements.push(el);
      group.children.push(el.uuid);
    });
    groups[b.name] = { group, parent: b.parent };
  });
  const outliner = [];
  Object.values(groups).forEach(({ group, parent }) => {
    if (parent && groups[parent]) groups[parent].group.children.push(group);
    else outliner.push(group);
  });
  return {
    meta: { format_version: '4.10', model_format: 'bedrock', box_uv: true },
    name: name || id,
    model_identifier: geometryId(ns, id),
    visible_box: [3, 3, 1],
    variable_placeholders: '',
    variable_placeholder_buttons: [],
    timeline_setups: [],
    unhandled_root_fields: {},
    resolution: { width: model.textureWidth, height: model.textureHeight },
    elements,
    outliner,
    textures: textureDataUrl ? [{
      path: '',
      name: `${id}.png`,
      folder: '',
      namespace: '',
      id: '0',
      width: model.textureWidth,
      height: model.textureHeight,
      uv_width: model.textureWidth,
      uv_height: model.textureHeight,
      particle: false,
      use_as_default: true,
      layers_enabled: false,
      render_mode: 'default',
      render_sides: 'auto',
      frame_time: 1,
      frame_order_type: 'loop',
      frame_order: '',
      frame_interpolate: false,
      visible: true,
      internal: true,
      saved: false,
      uuid: uuid(),
      relative_path: '',
      source: textureDataUrl,
    }] : [],
    animations: [],
  };
}

/** Modelo de bloco simples (cubo) para o Blockbench (formato Java Block/Item). */
export function blockBbmodel({ id, name, textureDataUrl }) {
  const face = (texture = 0) => ({ uv: [0, 0, 16, 16], texture });
  const cubeId = uuid();
  return {
    meta: { format_version: '4.10', model_format: 'java_block', box_uv: false },
    name: name || id,
    parent: '',
    ambientocclusion: true,
    front_gui_light: false,
    visible_box: [1, 1, 0],
    variable_placeholders: '',
    variable_placeholder_buttons: [],
    timeline_setups: [],
    unhandled_root_fields: {},
    resolution: { width: 16, height: 16 },
    elements: [{
      name: id,
      box_uv: false,
      rescale: false,
      locked: false,
      render_order: 'default',
      allow_mirror_modeling: true,
      from: [0, 0, 0],
      to: [16, 16, 16],
      autouv: 0,
      color: 0,
      origin: [8, 8, 8],
      faces: { north: face(), east: face(), south: face(), west: face(), up: face(), down: face() },
      type: 'cube',
      uuid: cubeId,
    }],
    outliner: [cubeId],
    textures: [{
      path: '', name: `${id}.png`, folder: 'block', namespace: '', id: '0',
      width: 16, height: 16, uv_width: 16, uv_height: 16, particle: false,
      render_mode: 'default', visible: true, internal: true, saved: false, uuid: uuid(), source: textureDataUrl,
    }],
  };
}
