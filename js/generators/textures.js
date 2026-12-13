/**
 * Texturas em pixel art geradas por código.
 *
 *  - Itens 16x16: cada estilo (lingote, espada, pão de queijo...) é desenhado com
 *    primitivas simples; depois o gerador aplica sombreamento e contorno automáticos.
 *  - Blocos 16x16: padrões procedurais (minério, tijolos, tábuas, vidro...).
 *  - Criaturas: pinta cada cubo do modelo seguindo o layout "box UV" (rosto na frente).
 *
 * Tudo é determinístico: o mesmo item gera sempre a mesma textura, e o usuário pode
 * editar o resultado no editor de pixels da Pré-visualização.
 */
import { PixelImage, hexToRgb, shade, mix, rng } from './png.js';
import { cubeFaceRects } from './models.js';

const T = null; // transparente

/* ------------------------------------------------------------------ */
/* Itens                                                               */
/* ------------------------------------------------------------------ */

/**
 * Tela de desenho com "papéis" em vez de cores:
 *  a = cor principal, h = brilho, s = secundária, t = secundária escura,
 *  k = preto (detalhes), w = branco, d = principal escura (forçada).
 */
class Sketch {
  constructor(size = 16) {
    this.size = size;
    this.cells = Array.from({ length: size * size }, () => T);
  }
  px(x, y, role) {
    x = Math.round(x); y = Math.round(y);
    if (x < 1 || y < 1 || x > this.size - 2 || y > this.size - 2) return; // margem para o contorno
    this.cells[y * this.size + x] = role;
  }
  at(x, y) {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return T;
    return this.cells[y * this.size + x];
  }
  rect(x, y, w, h, role) { for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.px(x + i, y + j, role); }
  /** Linha de Bresenham. */
  line(x0, y0, x1, y1, role, thick = 1) {
    const dx = Math.abs(x1 - x0); const sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0); const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy; let x = x0; let y = y0;
    for (;;) {
      this.px(x, y, role);
      if (thick > 1) this.px(x + 1, y, role);
      if (thick > 2) this.px(x, y + 1, role);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
  }
  circle(cx, cy, r, role) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x += 1) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.3) this.px(x, y, role);
      }
    }
  }
  ellipse(cx, cy, rx, ry, role) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.05) this.px(x, y, role);
      }
    }
  }
  /** Linhas de texto (útil para formas pequenas e detalhadas). */
  rows(x0, y0, lines, map = {}) {
    lines.forEach((line, j) => {
      [...line].forEach((ch, i) => {
        if (ch === '.') return;
        this.px(x0 + i, y0 + j, map[ch] || ch);
      });
    });
  }
}

const ITEM_DRAW = {
  ingot(s) {
    for (let y = 5; y <= 10; y += 1) {
      const x0 = 3 + (10 - y);
      for (let x = x0; x < x0 + 8; x += 1) s.px(x, y, y === 5 ? 'h' : 'a');
    }
    s.line(9, 6, 12, 6, 'h');
  },
  gem(s) {
    const widths = [6, 8, 10, 12, 12, 10, 8, 6, 4, 2];
    widths.forEach((w, j) => {
      const y = 3 + j;
      const x0 = 8 - w / 2;
      for (let x = x0; x < x0 + w; x += 1) s.px(x, y, j === 3 ? 'd' : 'a');
    });
    s.line(5, 4, 7, 4, 'h'); s.px(5, 5, 'h'); s.px(9, 7, 'h'); s.px(8, 8, 'h');
  },
  sword(s) {
    for (let i = 0; i <= 7; i += 1) {
      s.px(6 + i, 10 - i, 'a');
      s.px(7 + i, 10 - i, 'h');
      s.px(7 + i, 11 - i, 'a');
    }
    s.line(3, 9, 7, 13, 's', 1);
    s.line(4, 12, 3, 13, 't');
    s.px(2, 14, 's');
  },
  dagger(s) {
    for (let i = 0; i <= 4; i += 1) {
      s.px(7 + i, 9 - i, 'a');
      s.px(8 + i, 9 - i, 'h');
      s.px(8 + i, 10 - i, 'a');
    }
    s.line(5, 9, 8, 12, 's');
    s.line(6, 11, 4, 13, 't');
    s.px(3, 14, 's');
  },
  hammer(s) {
    s.line(3, 13, 9, 7, 't');
    s.line(4, 13, 10, 7, 's');
    s.rows(6, 1, [
      '...aa...',
      '..aaaa..',
      '.ahaaaa.',
      'ahaaaaaa',
      '.aaaaaaa',
      '..aaaaa.',
      '...aaa..',
    ]);
  },
  pickaxe(s) {
    s.line(3, 13, 10, 6, 't');
    s.line(4, 13, 11, 6, 's');
    s.rows(4, 2, [
      '..aaaaa...',
      '.aahhhaaa.',
      'aa.....aaa',
      'a.......aa',
      '.........a',
      '.........a',
    ]);
  },
  axe(s) {
    s.ellipse(7.5, 5.5, 3.6, 3.6, 'a');
    s.line(4, 4, 4, 7, 'h');
    s.line(5, 3, 5, 8, 'h');
    s.line(3, 14, 12, 3, 't');
    s.line(4, 14, 13, 3, 's');
  },
  staff(s) {
    s.line(3, 14, 10, 7, 't');
    s.line(4, 14, 11, 7, 's');
    s.circle(11.5, 4.5, 2.6, 'a');
    s.px(10, 3, 'h'); s.px(11, 3, 'h'); s.px(10, 4, 'h');
    s.px(13, 7, 't'); s.px(9, 3, 's');
  },
  orb(s) {
    s.circle(7.5, 7.5, 5.5, 'a');
    s.circle(9, 9, 2.5, 'd');
    s.px(5, 4, 'h'); s.px(6, 4, 'h'); s.px(5, 5, 'h'); s.px(4, 6, 'h');
  },
  scale(s) {
    s.ellipse(7.5, 7, 5, 6, 'a');
    s.line(4, 5, 11, 5, 'd'); s.line(4, 9, 11, 9, 'd');
    s.px(6, 3, 'h'); s.px(5, 4, 'h'); s.px(6, 7, 'h'); s.px(5, 11, 'h');
  },
  crystal(s) {
    s.rows(4, 1, [
      '...a....',
      '..aha...',
      '..aha.a.',
      '.aahaaha',
      '.aahaaha',
      '.aahaada',
      'aaahaada',
      'aaahadaa',
      '.aahadd.',
      '.aaaad..',
      '..aaa...',
    ]);
    s.rect(3, 12, 10, 2, 's');
  },
  dust(s) {
    s.ellipse(7.5, 10, 6, 3, 'a');
    s.ellipse(7, 8, 4, 2.5, 'a');
    s.px(5, 7, 'h'); s.px(9, 9, 'h'); s.px(4, 10, 'd'); s.px(11, 11, 'd'); s.px(7, 11, 'h');
  },
  coin(s) {
    s.circle(7.5, 7.5, 5.5, 'a');
    s.circle(7.5, 7.5, 3.5, 'd');
    s.circle(7.5, 7.5, 2.5, 'a');
    s.px(5, 4, 'h'); s.px(4, 5, 'h');
  },
  key(s) {
    s.circle(4.5, 5.5, 2.6, 'a');
    s.px(4, 5, T); s.px(5, 5, T); s.px(4, 6, T); s.px(5, 6, T);
    s.line(6, 7, 13, 14, 'a', 2);
    s.px(11, 14, 'a'); s.px(10, 13, 'a'); s.px(12, 11, 'a'); s.px(13, 12, 'a');
    s.px(3, 4, 'h');
  },
  ring(s) {
    s.circle(7.5, 9, 4.5, 'a');
    s.circle(7.5, 9, 2.3, T);
    s.rows(6, 2, ['.s.', 'sws', '.s.']);
    s.px(4, 7, 'h');
  },
  scroll(s) {
    s.rect(4, 3, 8, 10, 'w');
    s.rect(3, 2, 10, 2, 's');
    s.rect(3, 12, 10, 2, 's');
    s.line(5, 6, 10, 6, 'a'); s.line(5, 8, 10, 8, 'a'); s.line(5, 10, 9, 10, 'a');
  },
  potion(s) {
    s.rect(7, 2, 2, 2, 's');
    s.rect(6, 1, 4, 1, 't');
    s.rect(7, 4, 2, 2, 'w');
    s.circle(7.5, 10, 4.2, 'a');
    s.line(4, 8, 11, 8, 'h');
    s.px(5, 10, 'h');
  },
  gear(s) {
    s.circle(7.5, 7.5, 4.5, 'a');
    [[7, 1], [8, 1], [7, 14], [8, 14], [1, 7], [1, 8], [14, 7], [14, 8], [3, 3], [12, 3], [3, 12], [12, 12]].forEach(([x, y]) => s.px(x, y, 'a'));
    s.rect(7, 2, 2, 2, 'a'); s.rect(7, 12, 2, 2, 'a'); s.rect(2, 7, 2, 2, 'a'); s.rect(12, 7, 2, 2, 'a');
    s.circle(7.5, 7.5, 1.6, T);
    s.px(5, 4, 'h');
  },
  fur(s) {
    s.ellipse(7.5, 8, 6, 5, 'a');
    for (let i = 0; i < 6; i += 1) s.px(3 + i * 2, 13, 'a');
    s.line(4, 6, 6, 8, 'd'); s.line(9, 5, 11, 7, 'd'); s.line(6, 10, 8, 12, 'd');
    s.px(5, 4, 'h'); s.px(9, 9, 'h');
  },
  bread(s) {
    s.ellipse(7.5, 8.5, 6, 3.6, 'a');
    s.line(4, 7, 5, 8, 'h'); s.line(7, 6, 8, 7, 'h'); s.line(10, 6, 11, 7, 'h');
    s.line(3, 11, 12, 11, 'd');
  },
  bread_roll(s) {
    // Pãozinho redondo (ex.: pão de queijo): bolinha dourada com manchinhas.
    s.circle(7.5, 8.5, 4.6, 'a');
    s.px(5, 6, 'h'); s.px(6, 5, 'h'); s.px(6, 6, 'h');
    s.px(9, 7, 'd'); s.px(7, 10, 'd'); s.px(10, 10, 'd'); s.px(5, 9, 'd');
    s.line(4, 12, 11, 12, 'd');
  },
  sweet(s) {
    // Docinho (ex.: brigadeiro) na forminha.
    s.circle(7.5, 7, 3.8, 'a');
    [[6, 5], [9, 6], [7, 8], [5, 7], [9, 9], [8, 4]].forEach(([x, y]) => s.px(x, y, 'h'));
    s.rows(3, 10, ['s.s.s.s.s.', 'ssssssssss', '.tttttttt.']);
  },
  pie(s) {
    s.ellipse(7.5, 9, 6, 3.5, 'a');
    s.ellipse(7.5, 8, 5, 2.4, 'd');
    s.line(4, 8, 11, 8, 'h'); s.line(7, 6, 7, 10, 'h');
    s.rect(2, 11, 12, 2, 's');
  },
  bowl(s) {
    s.ellipse(7.5, 7, 6, 2, 'a');
    s.px(5, 6, 'h'); s.px(9, 7, 'h');
    s.rows(1, 8, ['.ssssssssssss.', '..ssssssssss..', '...tttttttt...', '.....tttt.....']);
  },
  can(s) {
    s.rect(4, 3, 8, 11, 'a');
    s.rect(4, 2, 8, 1, 's');
    s.rect(4, 14 - 1, 8, 1, 's');
    s.rect(4, 6, 8, 4, 'w');
    s.line(5, 7, 10, 7, 'd');
    s.px(5, 4, 'h'); s.px(5, 5, 'h');
  },
  box(s) {
    s.rect(3, 4, 10, 9, 'a');
    s.rect(3, 4, 10, 2, 'h');
    s.line(8, 4, 8, 12, 's');
    s.line(3, 8, 12, 8, 's');
  },
  meat(s) {
    s.ellipse(8.5, 7, 5, 4.2, 'a');
    s.ellipse(9, 7, 2.5, 2, 'd');
    s.line(4, 10, 2, 13, 'w', 2);
    s.px(1, 13, 'w'); s.px(2, 14, 'w');
    s.px(6, 4, 'h'); s.px(7, 4, 'h');
  },
  fruit(s) {
    s.circle(7.5, 9, 4.6, 'a');
    s.line(8, 4, 8, 2, 't');
    s.rows(9, 2, ['ss.', 'sss', '.s.'], { s: 's' });
    s.px(5, 7, 'h'); s.px(6, 6, 'h');
  },
  feather(s) {
    s.line(3, 13, 12, 2, 't');
    for (let i = 0; i < 8; i += 1) {
      s.px(5 + i, 9 - i, 'a'); s.px(6 + i, 10 - i, 'a'); s.px(4 + i, 9 - i, 'h');
      s.px(6 + i, 9 - i, 'a');
    }
  },
  book(s) {
    s.rect(3, 2, 10, 12, 'a');
    s.rect(4, 3, 8, 10, 'd');
    s.rect(3, 13, 10, 1, 'w');
    s.rect(6, 5, 4, 3, 's');
    s.line(3, 2, 3, 13, 'h');
  },
};

/** Converte o esboço em imagem: cores, sombreamento automático e contorno. */
function renderSketch(sketch, primaryHex, secondaryHex, seed) {
  const size = sketch.size;
  const img = new PixelImage(size, size);
  const p = hexToRgb(primaryHex);
  const sc = hexToRgb(secondaryHex);
  const rand = rng(seed);
  const palette = {
    a: p, h: shade(p, 1.45), d: shade(p, 0.68),
    s: sc, t: shade(sc, 0.65), k: [24, 24, 28], w: [236, 236, 230],
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const role = sketch.at(x, y);
      if (!role) continue;
      let c = palette[role] || p;
      if (role === 'a' || role === 's') {
        // Sombreamento: bordas de cima/esquerda claras, de baixo/direita escuras.
        const lit = !sketch.at(x - 1, y) || !sketch.at(x, y - 1);
        const dark = !sketch.at(x + 1, y) || !sketch.at(x, y + 1);
        if (lit && !dark) c = shade(c, 1.2);
        else if (dark && !lit) c = shade(c, 0.78);
      }
      const n = 1 + (rand() - 0.5) * 0.08;
      img.set(x, y, c.map((v) => Math.max(0, Math.min(255, Math.round(v * n)))));
    }
  }
  // Contorno escuro em volta da forma.
  const outline = mix(shade(p, 0.32), [10, 12, 14], 0.35);
  const out = img.clone();
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (sketch.at(x, y)) continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => sketch.at(x + dx, y + dy));
      if (near) out.set(x, y, outline);
    }
  }
  return out;
}

export function itemTexture(item) {
  const sketch = new Sketch(16);
  const draw = ITEM_DRAW[item.style] || ITEM_DRAW.ingot;
  draw(sketch);
  return renderSketch(sketch, item.color, item.secondary_color, `item:${item.id}`);
}

/** Textura do livro-guia do pack. */
export function guideTexture(color = '#10b981') {
  const sketch = new Sketch(16);
  ITEM_DRAW.book(sketch);
  return renderSketch(sketch, color, '#f1c40f', 'guide');
}

/* ------------------------------------------------------------------ */
/* Blocos                                                              */
/* ------------------------------------------------------------------ */

const BLOCK_DRAW = {
  stone(img, p, s, r) {
    fillNoise(img, p, r, 0.12);
    for (let i = 0; i < 7; i += 1) {
      const x = Math.floor(r() * 16); const y = Math.floor(r() * 16);
      img.set(x, y, shade(p, 0.7)); img.set((x + 1) % 16, y, shade(p, 0.78));
    }
    for (let i = 0; i < 5; i += 1) img.set(Math.floor(r() * 16), Math.floor(r() * 16), shade(p, 1.18));
  },
  ore(img, p, s, r) {
    fillNoise(img, s, r, 0.12);
    const clusters = [[3, 3], [10, 4], [5, 10], [12, 11], [8, 7]];
    clusters.forEach(([cx, cy]) => {
      const pts = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]];
      pts.forEach(([dx, dy], i) => {
        if (i > 3 && r() < 0.5) return;
        img.set(cx + dx, cy + dy, i === 0 ? shade(p, 1.35) : i === 3 ? shade(p, 0.75) : p);
      });
    });
  },
  bricks(img, p, s, r) {
    fillNoise(img, p, r, 0.1);
    const mortar = shade(s, 1.1);
    for (let y = 0; y < 16; y += 1) {
      const row = Math.floor(y / 4);
      for (let x = 0; x < 16; x += 1) {
        const offset = row % 2 ? 4 : 0;
        if (y % 4 === 3 || (x + offset) % 8 === 7) img.set(x, y, mortar);
        else if (y % 4 === 0) img.set(x, y, shade(img.get(x, y), 1.12));
      }
    }
  },
  metal(img, p, s, r) {
    for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) img.set(x, y, shade(p, 0.9 + (16 - y) * 0.012 + (r() - 0.5) * 0.04));
    for (let i = 0; i < 16; i += 1) {
      img.set(i, 0, shade(p, 1.3)); img.set(0, i, shade(p, 1.25));
      img.set(i, 15, shade(p, 0.6)); img.set(15, i, shade(p, 0.65));
    }
    [[2, 2], [13, 2], [2, 13], [13, 13]].forEach(([x, y]) => { img.set(x, y, shade(s, 1.3)); img.set(x + 1, y + 1, shade(s, 0.6)); });
    for (let x = 3; x < 13; x += 1) img.set(x, 8, shade(p, 0.75));
  },
  crystal(img, p, s, r) {
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const band = Math.floor((x + y) / 4) % 3;
        img.set(x, y, shade(p, [1.25, 1, 0.75][band] + (r() - 0.5) * 0.06));
      }
    }
    for (let i = 0; i < 6; i += 1) img.set(Math.floor(r() * 16), Math.floor(r() * 16), [255, 255, 255]);
  },
  planks(img, p, s, r) {
    for (let y = 0; y < 16; y += 1) {
      const board = Math.floor(y / 4);
      for (let x = 0; x < 16; x += 1) {
        let c = shade(p, 0.92 + (board % 2) * 0.08 + (r() - 0.5) * 0.06);
        if (y % 4 === 3) c = shade(p, 0.62);
        const seam = (board % 2 ? 11 : 4);
        if (x === seam && y % 4 !== 3) c = shade(p, 0.7);
        if (r() < 0.06) c = shade(c, 0.85);
        img.set(x, y, c);
      }
    }
  },
  log(img, p, s, r) {
    for (let x = 0; x < 16; x += 1) {
      const stripe = (x % 4 === 0 || x % 7 === 3) ? 0.72 : 1;
      for (let y = 0; y < 16; y += 1) img.set(x, y, shade(p, stripe * (0.95 + (r() - 0.5) * 0.1)));
    }
  },
  leaves(img, p, s, r) {
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const v = r();
        if (v < 0.12) { img.set(x, y, [0, 0, 0], 0); continue; }
        img.set(x, y, shade(p, v < 0.4 ? 0.75 : v > 0.85 ? 1.2 : 1));
      }
    }
  },
  lamp(img, p, s, r) {
    fillNoise(img, shade(p, 1.15), r, 0.08);
    for (let y = 4; y < 12; y += 1) for (let x = 4; x < 12; x += 1) img.set(x, y, shade(p, 1.4 - (Math.abs(7.5 - x) + Math.abs(7.5 - y)) * 0.05));
    for (let i = 0; i < 16; i += 1) {
      [0, 15].forEach((e) => { img.set(i, e, shade(s, 0.9)); img.set(e, i, shade(s, 0.9)); });
      if (i > 2 && i < 13) { img.set(i, 7, shade(s, 1)); img.set(7, i, shade(s, 1)); }
    }
  },
  glass(img, p, s, r) {
    for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) img.set(x, y, p, 60);
    for (let i = 0; i < 16; i += 1) {
      [0, 15].forEach((e) => { img.set(i, e, shade(p, 0.8)); img.set(e, i, shade(p, 0.8)); });
    }
    [[3, 4], [4, 3], [4, 5], [5, 4], [10, 11], [11, 10]].forEach(([x, y]) => img.set(x, y, [255, 255, 255], 200));
  },
  sand(img, p, s, r) {
    fillNoise(img, p, r, 0.14);
    for (let i = 0; i < 10; i += 1) img.set(Math.floor(r() * 16), Math.floor(r() * 16), shade(s, 1));
  },
  wool(img, p, s, r) {
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const weave = ((x + y) % 4 === 0 || (x - y + 16) % 4 === 0) ? 0.92 : 1;
        img.set(x, y, shade(p, weave * (0.97 + (r() - 0.5) * 0.08)));
      }
    }
  },
};

function fillNoise(img, rgb, r, amount) {
  for (let y = 0; y < img.height; y += 1) {
    for (let x = 0; x < img.width; x += 1) img.set(x, y, shade(rgb, 1 + (r() - 0.5) * amount * 2));
  }
}

export function blockTexture(block) {
  const img = new PixelImage(16, 16);
  const draw = BLOCK_DRAW[block.style] || BLOCK_DRAW.stone;
  draw(img, hexToRgb(block.color), hexToRgb(block.secondary_color), rng(`block:${block.id}`));
  return img;
}

/** Blocos com transparência precisam de outro modo de renderização. */
export function blockRenderMethod(style) {
  if (style === 'glass') return 'blend';
  if (style === 'leaves') return 'alpha_test';
  return 'opaque';
}

/* ------------------------------------------------------------------ */
/* Criaturas                                                           */
/* ------------------------------------------------------------------ */

const ROLE_COLOR = {
  body: (p) => p,
  head: (p) => shade(p, 1.06),
  leg: (p) => shade(p, 0.8),
  limb: (p) => shade(p, 0.9),
  wing: (p, s) => s,
  accent: (p, s) => s,
  snout: (p) => shade(p, 1.25),
  horn: (p, s) => mix([232, 224, 200], s, 0.25),
  beak: (p, s) => mix(s, [245, 166, 35], 0.6),
  blob: (p) => p,
};

/**
 * Pinta a textura de uma criatura a partir do modelo (layout box UV).
 * @param {object} mob dados da criatura
 * @param {object} model modelo gerado por buildMobModel
 */
export function entityTexture(mob, model) {
  const img = new PixelImage(model.textureWidth, model.textureHeight);
  const p = hexToRgb(mob.color);
  const s = hexToRgb(mob.secondary_color);
  const r = rng(`entity:${mob.id}`);
  const faceShade = { up: 1.12, down: 0.72, east: 0.9, west: 0.9, north: 1, south: 0.86 };
  const spots = mob.model !== 'blob' && r() < 0.6;

  model.bones.forEach((bone) => {
    bone.cubes.forEach((cube) => {
      const base = (ROLE_COLOR[cube.role] || ROLE_COLOR.body)(p, s);
      const rects = cubeFaceRects(cube);
      Object.entries(rects).forEach(([face, [x0, y0, w, h]]) => {
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            let c = shade(base, faceShade[face] * (1 + (r() - 0.5) * 0.1));
            // Barriga mais clara e borda inferior das laterais um pouco mais escura.
            if (face === 'down' && (cube.role === 'body' || cube.role === 'blob')) c = mix(c, [235, 230, 215], 0.25);
            if (face !== 'up' && face !== 'down' && y === h - 1 && h > 2) c = shade(c, 0.85);
            if (spots && cube.role === 'body' && face !== 'down' && r() < 0.07) c = shade(s, 1.05);
            img.set(x0 + x, y0 + y, c);
          }
        }
      });
      if (cube.face) paintFace(img, rects.north, mob, cube);
    });
  });
  return img;
}

/** Olhos (e boca, se for hostil) na face da frente da cabeça. */
function paintFace(img, rect, mob, cube) {
  const [x0, y0, w, h] = rect;
  if (w < 3 || h < 3) return;
  const eyeY = y0 + Math.max(1, Math.floor(h * (cube.role === 'blob' ? 0.3 : 0.35)));
  const white = mob.behavior === 'hostile' ? [255, 90, 70] : [245, 245, 240];
  const pupil = [20, 20, 24];
  const left = x0 + Math.max(0, Math.floor(w * 0.2));
  const right = x0 + w - 1 - Math.max(0, Math.floor(w * 0.2));
  if (w >= 6) {
    img.set(left, eyeY, white); img.set(left + 1, eyeY, pupil);
    img.set(right, eyeY, white); img.set(right - 1, eyeY, pupil);
  } else {
    img.set(left, eyeY, pupil); img.set(right, eyeY, pupil);
  }
  if (mob.behavior === 'hostile' && h >= 5) {
    const my = y0 + h - 2;
    for (let x = left + 1; x <= right - 1; x += 1) img.set(x, my, [40, 16, 16]);
  } else if (cube.role === 'blob' && h >= 6) {
    img.set(x0 + Math.floor(w / 2) - 1, y0 + Math.floor(h * 0.6), [40, 30, 30]);
    img.set(x0 + Math.floor(w / 2), y0 + Math.floor(h * 0.6), [40, 30, 30]);
  }
}

/**
 * Textura de armadura vestida (peitoral) no layout do modelo humanoide do Bedrock
 * (geometry.humanoid.armor.chestplate): corpo em [16,16] e braços em [40,16].
 */
export function armorTexture(item) {
  const img = new PixelImage(64, 32);
  const p = hexToRgb(item.color);
  const s = hexToRgb(item.secondary_color);
  const r = rng(`armor:${item.id}`);
  const cubes = [{ size: [8, 12, 4], uv: [16, 16] }, { size: [4, 12, 4], uv: [40, 16] }];
  cubes.forEach((cube) => {
    Object.entries(cubeFaceRects(cube)).forEach(([face, [x0, y0, w, h]]) => {
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          let col = shade(p, (face === 'up' ? 1.15 : face === 'down' ? 0.75 : 1) * (1 + (r() - 0.5) * 0.12));
          if (face !== 'up' && face !== 'down' && (y === 0 || y === h - 1)) col = shade(s, 1);
          if (face === 'north' && cube.size[0] === 8 && (x === 3 || x === 4) && y > 1 && y < h - 2) col = shade(p, 1.25);
          img.set(x0 + x, y0 + y, col);
        }
      }
    });
  });
  return img;
}

/* ------------------------------------------------------------------ */
/* Ícone do pack                                                       */
/* ------------------------------------------------------------------ */

/**
 * Ícone 128x128: fundo grafite com borda esmeralda e o item principal no centro.
 * @param {PixelImage|null} feature textura 16x16 em destaque (ou null)
 */
export function packIcon(feature, edition = 'java') {
  const img = new PixelImage(32, 32);
  const top = [32, 38, 44];
  const bottom = [14, 17, 19];
  const accent = edition === 'bedrock' ? [34, 211, 238] : [16, 185, 129];
  for (let y = 0; y < 32; y += 1) {
    for (let x = 0; x < 32; x += 1) {
      const corner = (x < 2 || x > 29) && (y < 2 || y > 29) && (Math.abs(x - 15.5) + Math.abs(y - 15.5) > 28);
      if (corner) continue;
      img.set(x, y, mix(top, bottom, y / 31));
      if (x === 1 || y === 1 || x === 30 || y === 30) img.set(x, y, accent);
    }
  }
  const art = feature || itemTexture({ id: 'icon', style: 'gem', color: '#10b981', secondary_color: '#3d4750' });
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const px = art.get(x, y);
      if (px[3] > 10) img.set(8 + x, 7 + y, px);
    }
  }
  // "Bigorna" estilizada embaixo.
  for (let x = 9; x < 23; x += 1) img.set(x, 25, [70, 80, 88]);
  for (let x = 12; x < 20; x += 1) { img.set(x, 26, [55, 63, 70]); img.set(x, 27, [55, 63, 70]); }
  return img.scaled(4);
}
