/**
 * Imagens em pixel (RGBA) + codificador/decodificador PNG em JavaScript puro.
 *
 * Não depende de <canvas>: assim as texturas são geradas de forma síncrona e
 * idêntica em qualquer navegador. O PNG gerado usa blocos "stored" do zlib
 * (sem compressão), o que para texturas 16x16 a 128x128 fica pequeno o bastante.
 */

/* ------------------------------------------------------------------ */
/* Cores                                                               */
/* ------------------------------------------------------------------ */

/** "#10b981" -> [16, 185, 129] */
export function hexToRgb(hex) {
  const h = String(hex || '#888888').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  return `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
}

/** Escurece (f < 1) ou clareia (f > 1) uma cor. */
export function shade(rgb, f) {
  if (f >= 1) {
    const t = f - 1;
    return rgb.map((v) => Math.round(v + (255 - v) * t));
  }
  return rgb.map((v) => Math.round(v * f));
}

/** Mistura duas cores (t = 0 -> a, t = 1 -> b). */
export function mix(a, b, t) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}

/** Gerador pseudoaleatório determinístico (mesma semente = mesma textura). */
export function rng(seedText) {
  let h = 1779033703 ^ String(seedText).length;
  for (let i = 0; i < String(seedText).length; i += 1) {
    h = Math.imul(h ^ String(seedText).charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hash curto e estável de um texto (usado em IDs e números de modelo). */
export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < String(text).length; i += 1) {
    h ^= String(text).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* ------------------------------------------------------------------ */
/* Imagem RGBA                                                         */
/* ------------------------------------------------------------------ */

export class PixelImage {
  constructor(width, height, data) {
    this.width = width;
    this.height = height;
    this.data = data || new Uint8ClampedArray(width * height * 4);
  }

  get(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return [0, 0, 0, 0];
    const i = (y * this.width + x) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]];
  }

  set(x, y, rgb, alpha = 255) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 4;
    this.data[i] = rgb[0];
    this.data[i + 1] = rgb[1];
    this.data[i + 2] = rgb[2];
    this.data[i + 3] = rgb.length > 3 ? rgb[3] : alpha;
  }

  fillRect(x, y, w, h, rgb, alpha = 255) {
    for (let yy = y; yy < y + h; yy += 1) for (let xx = x; xx < x + w; xx += 1) this.set(xx, yy, rgb, alpha);
  }

  clone() {
    return new PixelImage(this.width, this.height, new Uint8ClampedArray(this.data));
  }

  /** Amplia a imagem (vizinho mais próximo) — usada nos ícones do pack. */
  scaled(factor) {
    const out = new PixelImage(this.width * factor, this.height * factor);
    for (let y = 0; y < out.height; y += 1) {
      for (let x = 0; x < out.width; x += 1) out.set(x, y, this.get(Math.floor(x / factor), Math.floor(y / factor)));
    }
    return out;
  }

  toPNG() {
    return encodePNG(this.width, this.height, this.data);
  }

  toDataURL() {
    return `data:image/png;base64,${bytesToBase64(this.toPNG())}`;
  }

  /** Formato compacto para salvar no navegador (edição de textura). */
  serialize() {
    return { w: this.width, h: this.height, rgba: bytesToBase64(new Uint8Array(this.data.buffer, this.data.byteOffset, this.data.byteLength)) };
  }

  static deserialize(obj) {
    if (!obj || !obj.w || !obj.h || !obj.rgba) return null;
    const bytes = base64ToBytes(obj.rgba);
    if (bytes.length !== obj.w * obj.h * 4) return null;
    return new PixelImage(obj.w, obj.h, new Uint8ClampedArray(bytes));
  }
}

/* ------------------------------------------------------------------ */
/* Base64                                                              */
/* ------------------------------------------------------------------ */

export function bytesToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(bin);
}

export function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/* ------------------------------------------------------------------ */
/* PNG                                                                 */
/* ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes, start = 0, end = bytes.length) {
  let c = 0xffffffff;
  for (let i = start; i < end; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes) {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

/** zlib com blocos sem compressão (válido para qualquer leitor de PNG). */
function zlibStored(raw) {
  const blocks = Math.max(1, Math.ceil(raw.length / 65535));
  const out = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  let p = 0;
  out[p++] = 0x78;
  out[p++] = 0x01;
  for (let i = 0; i < blocks; i += 1) {
    const start = i * 65535;
    const len = Math.min(65535, raw.length - start);
    out[p++] = i === blocks - 1 ? 1 : 0;
    out[p++] = len & 255;
    out[p++] = (len >> 8) & 255;
    out[p++] = ~len & 255;
    out[p++] = (~len >> 8) & 255;
    out.set(raw.subarray(start, start + len), p);
    p += len;
  }
  const ad = adler32(raw);
  out[p++] = (ad >>> 24) & 255;
  out[p++] = (ad >>> 16) & 255;
  out[p++] = (ad >>> 8) & 255;
  out[p++] = ad & 255;
  return out;
}

export function encodePNG(width, height, rgba) {
  const raw = new Uint8Array((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0; // filtro "None"
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  }
  const idat = zlibStored(raw);
  const chunks = [];
  const chunk = (type, data) => {
    const buf = new Uint8Array(12 + data.length);
    const dv = new DataView(buf.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i += 1) buf[4 + i] = type.charCodeAt(i);
    buf.set(data, 8);
    dv.setUint32(8 + data.length, crc32(buf, 4, 8 + data.length));
    chunks.push(buf);
  };
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 6; // RGBA
  chunk('IHDR', ihdr);
  chunk('IDAT', idat);
  chunk('IEND', new Uint8Array(0));
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const total = sig.length + chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let p = 0;
  out.set(sig, p);
  p += sig.length;
  chunks.forEach((c) => { out.set(c, p); p += c.length; });
  return out;
}

/**
 * Lê um PNG enviado pelo usuário (para importar texturas) usando o navegador.
 * @returns {Promise<PixelImage>}
 */
export async function decodeImageFile(file, maxSize = 256) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
      el.src = url;
    });
    const w = Math.min(maxSize, img.naturalWidth);
    const h = Math.min(maxSize, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    return new PixelImage(w, h, new Uint8ClampedArray(data));
  } finally {
    URL.revokeObjectURL(url);
  }
}
