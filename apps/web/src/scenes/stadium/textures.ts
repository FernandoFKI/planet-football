import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';
import { seeded } from './random';
import type { Mowing } from './stadiumSpec';

/**
 * Texturas pequenas desenhadas em canvas (nada baixado, nada de foto): grama
 * cortada, painéis de fachada, tijolo, piso, estacionamento, telão e brilho.
 */

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d')! };
}

function texture(c: HTMLCanvasElement, repeat = true): Texture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Ruído fino por cima (folhas de grama, poros do concreto). */
function noise(g: CanvasRenderingContext2D, w: number, h: number, alpha: number, seed = 3) {
  const rand = seeded(seed);
  for (let i = 0; i < (w * h) / 6; i++) {
    const v = rand() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${alpha * rand()})`;
    g.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 1, 1);
  }
}

/**
 * Grama: duas faixas por repetição (claro e escuro). Para `checker`, um
 * xadrez 2 × 2. A UV do campo é em unidades do mundo (ver Pitch).
 */
export function grassTexture(mowing: Mowing) {
  const W = 128;
  const H = mowing === 'checker' ? 128 : 16;
  const { c, g } = canvas(W, H);
  const light = '#3A9A55';
  const dark = '#2F8549';
  if (mowing === 'checker') {
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        g.fillStyle = (i + j) % 2 ? dark : light;
        g.fillRect((i * W) / 2, (j * H) / 2, W / 2, H / 2);
      }
  } else {
    g.fillStyle = light;
    g.fillRect(0, 0, W / 2, H);
    g.fillStyle = dark;
    g.fillRect(W / 2, 0, W / 2, H);
  }
  noise(g, W, H, 0.18);
  return texture(c);
}

/** Painéis de fachada: base da cor pedida, variações de tom e portões embaixo. */
export function panelTexture(base: string, accent: string) {
  const W = 256;
  const H = 128;
  const { c, g } = canvas(W, H);
  const rand = seeded(11);
  const cols = 8;
  const rows = 4;
  const cw = W / cols;
  const rh = H / rows;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      g.fillStyle = base;
      g.fillRect(i * cw, j * rh, cw, rh);
      const v = rand();
      // painéis um pouco mais claros ou escuros, e alguns na cor de destaque
      g.fillStyle =
        v < 0.14
          ? accent
          : v < 0.5
            ? 'rgba(255,255,255,0.16)'
            : v < 0.8
              ? 'rgba(0,0,0,0.1)'
              : 'rgba(0,0,0,0)';
      g.globalAlpha = v < 0.14 ? 0.55 : 1;
      g.fillRect(i * cw, j * rh, cw, rh);
      g.globalAlpha = 1;
      // juntas
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(i * cw, j * rh, 1.5, rh);
      g.fillRect(i * cw, j * rh, cw, 1);
    }
  }
  // faixa de vidro escura no meio (camarotes) e portões embaixo
  g.fillStyle = 'rgba(20,32,40,0.55)';
  g.fillRect(0, H * 0.46, W, H * 0.06);
  g.fillStyle = 'rgba(14,22,28,0.85)';
  for (let i = 1; i < cols; i += 3) g.fillRect(i * cw + 4, H * 0.82, cw - 8, H * 0.18);
  return texture(c);
}

/** Concreto: placas com juntas e um friso na cor do clube no alto. */
export function concreteTexture(base: string, band: string) {
  const W = 128;
  const H = 128;
  const { c, g } = canvas(W, H);
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  noise(g, W, H, 0.12, 5);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 16; y < H; y += 24) g.fillRect(0, y, W, 1);
  for (let x = 0; x < W; x += 32) g.fillRect(x, 0, 1, H);
  // aberturas (rampas e janelas) e portão
  g.fillStyle = 'rgba(30,38,44,0.45)';
  for (let x = 6; x < W; x += 32) g.fillRect(x, 40, 20, 8);
  g.fillStyle = 'rgba(16,22,28,0.8)';
  g.fillRect(40, 104, 48, 24);
  g.fillStyle = band;
  g.fillRect(0, 0, W, 10);
  return texture(c);
}

/** Tijolo aparente (tribunas inglesas antigas). */
export function brickTexture() {
  const W = 128;
  const H = 64;
  const { c, g } = canvas(W, H);
  g.fillStyle = '#7F4536';
  g.fillRect(0, 0, W, H);
  const rand = seeded(17);
  const bw = 16;
  const bh = 6;
  for (let y = 0; y < H; y += bh) {
    const off = (y / bh) % 2 ? bw / 2 : 0;
    for (let x = -bw; x < W; x += bw) {
      const v = 0.85 + rand() * 0.3;
      g.fillStyle = `rgb(${Math.round(140 * v)},${Math.round(74 * v)},${Math.round(56 * v)})`;
      g.fillRect(x + off + 1, y + 1, bw - 2, bh - 2);
    }
  }
  // janelas
  g.fillStyle = 'rgba(28,36,42,0.75)';
  for (let x = 8; x < W; x += 32) g.fillRect(x, 22, 14, 14);
  return texture(c);
}

/** Piso da esplanada: placas claras com juntas. */
export function pavingTexture(dark: boolean) {
  const S = 64;
  const { c, g } = canvas(S, S);
  g.fillStyle = dark ? '#8E959A' : '#D8D6CF';
  g.fillRect(0, 0, S, S);
  noise(g, S, S, 0.1, 7);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let k = 0; k < S; k += 16) {
    g.fillRect(k, 0, 1, S);
    g.fillRect(0, k, S, 1);
  }
  return texture(c);
}

/** Asfalto do estacionamento com as vagas. */
export function parkingTexture() {
  const W = 64;
  const H = 64;
  const { c, g } = canvas(W, H);
  g.fillStyle = '#4A5056';
  g.fillRect(0, 0, W, H);
  noise(g, W, H, 0.15, 9);
  g.fillStyle = 'rgba(240,240,235,0.85)';
  g.fillRect(0, 0, W, 2);
  g.fillRect(0, 0, 2, H * 0.4);
  g.fillRect(0, H * 0.6, 2, H * 0.4);
  return texture(c);
}

/** Rua: asfalto com faixa central tracejada (eixo ao longo de v). */
export function roadTexture() {
  const W = 32;
  const H = 64;
  const { c, g } = canvas(W, H);
  g.fillStyle = '#3E4449';
  g.fillRect(0, 0, W, H);
  noise(g, W, H, 0.12, 13);
  g.fillStyle = '#E9D27A';
  g.fillRect(W / 2 - 1, 0, 2, H / 2);
  g.fillStyle = 'rgba(235,235,230,0.8)';
  g.fillRect(1, 0, 1, H);
  g.fillRect(W - 2, 0, 1, H);
  return texture(c);
}

/** Telão: degradê nas cores do clube com a grade de pixels (sem texto nem marca). */
export function screenTexture(a: string, b: string) {
  const W = 128;
  const H = 48;
  const { c, g } = canvas(W, H);
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, a);
  grad.addColorStop(1, b);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.beginPath();
  g.arc(W / 2, H / 2, H * 0.32, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let x = 0; x < W; x += 2) g.fillRect(x, 0, 1, H);
  for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1);
  return texture(c, false);
}

/** Painel do refletor: grade de lâmpadas redondas. */
export function lampTexture() {
  const W = 64;
  const H = 32;
  const { c, g } = canvas(W, H);
  g.fillStyle = '#3A4248';
  g.fillRect(0, 0, W, H);
  for (let x = 4; x < W; x += 8)
    for (let y = 4; y < H; y += 8) {
      g.fillStyle = '#FFFFFF';
      g.beginPath();
      g.arc(x, y, 3, 0, Math.PI * 2);
      g.fill();
    }
  return texture(c, false);
}

/** Brilho radial para os refletores à noite (sprite aditivo). */
export function glowTexture() {
  const S = 64;
  const { c, g } = canvas(S, S);
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(255,246,220,1)');
  grad.addColorStop(0.25, 'rgba(255,236,190,0.55)');
  grad.addColorStop(1, 'rgba(255,230,180,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return texture(c, false);
}

/**
 * Cobertura: membrana clara com costuras (anel) ou telha metálica com nervuras
 * (tribunas). Multiplica as cores de vértice, então fica em tons de cinza.
 */
export function roofTexture(kind: 'membrane' | 'metal') {
  const W = 64;
  const H = 64;
  const { c, g } = canvas(W, H);
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, W, H);
  if (kind === 'membrane') {
    const grad = g.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0.1)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.1)');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(0, 0, 2, H);
  } else {
    for (let x = 0; x < W; x += 8) {
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.fillRect(x, 0, 2, H);
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.fillRect(x + 3, 0, 1, H);
    }
  }
  noise(g, W, H, 0.06, 19);
  return texture(c);
}
