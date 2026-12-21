/**
 * Canvas textures: device faces drawn from the catalogue's real port layouts, and text
 * labels drawn with the phone's own fonts (no font download).
 */
import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import type { DeviceModel, PortModel } from '../../engine';
import { faceHeightM } from '../targets/build';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const cache = new Map<string, CanvasTexture>();

function finish(canvas: HTMLCanvasElement): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  tex.minFilter = LinearMipmapLinearFilter;
  return tex;
}

/** Wrap a canvas you have drawn yourself. */
export function canvasTexture(canvas: HTMLCanvasElement): CanvasTexture {
  return finish(canvas);
}

export interface TextOptions {
  /** Pixel height of the text. */
  size?: number;
  colour?: string;
  background?: string;
  weight?: number;
  padding?: number;
}

export function textTexture(
  text: string,
  opts: TextOptions = {},
): { texture: CanvasTexture; aspect: number } {
  const size = opts.size ?? 64;
  const key = `text|${text}|${JSON.stringify(opts)}`;
  const pad = opts.padding ?? size * 0.3;
  const measure = document.createElement('canvas').getContext('2d');
  const font = `${opts.weight ?? 600} ${size}px ${FONT}`;
  let width = size * text.length * 0.6;
  if (measure) {
    measure.font = font;
    width = measure.measureText(text).width;
  }
  const w = Math.ceil(width + pad * 2);
  const h = Math.ceil(size * 1.3 + pad * 2);
  const cached = cache.get(key);
  if (cached) return { texture: cached, aspect: w / h };
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (opts.background) {
      ctx.fillStyle = opts.background;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.font = font;
    ctx.fillStyle = opts.colour ?? '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(text, w / 2, h / 2);
  }
  const texture = finish(canvas);
  cache.set(key, texture);
  return { texture, aspect: w / h };
}

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((n >> 16) & 255) + amount);
  const g = clamp(((n >> 8) & 255) + amount);
  const b = clamp((n & 255) + amount);
  return `rgb(${r},${g},${b})`;
}

function drawPort(
  ctx: CanvasRenderingContext2D,
  p: PortModel,
  s: number,
  faceHmm: number,
  showNumber: string | null,
): void {
  const cx = p.xMm * s;
  const cy = (faceHmm - p.yMm) * s;
  const w = p.wMm * s;
  const h = p.hMm * s;
  switch (p.kind) {
    case 'rj45': {
      const pw = w * 0.78;
      const ph = h * 0.62;
      ctx.fillStyle = '#0a0b0d';
      ctx.fillRect(cx - pw / 2, cy - ph / 2, pw, ph);
      ctx.fillStyle = '#1d2026';
      ctx.fillRect(cx - pw * 0.3, cy + ph * 0.1, pw * 0.6, ph * 0.35);
      ctx.strokeStyle = '#5c6470';
      ctx.lineWidth = Math.max(1, s * 0.5);
      ctx.strokeRect(cx - pw / 2, cy - ph / 2, pw, ph);
      break;
    }
    case 'sfp-cage': {
      ctx.fillStyle = '#8b939e';
      ctx.fillRect(cx - w * 0.42, cy - h * 0.32, w * 0.84, h * 0.64);
      ctx.fillStyle = '#16181c';
      ctx.fillRect(cx - w * 0.34, cy - h * 0.2, w * 0.68, h * 0.4);
      break;
    }
    case 'lc-duplex': {
      ctx.fillStyle = '#1f7f82';
      ctx.fillRect(cx - w * 0.44, cy - h * 0.36, w * 0.88, h * 0.72);
      ctx.fillStyle = '#081012';
      for (const dx of [-0.21, 0.21])
        ctx.fillRect(cx + (dx - 0.15) * w, cy - h * 0.2, w * 0.3, h * 0.4);
      break;
    }
    case 'console': {
      ctx.fillStyle = '#1a3d6b';
      ctx.fillRect(cx - w * 0.38, cy - h * 0.3, w * 0.76, h * 0.6);
      break;
    }
    case 'c14-inlet':
    case 'c13-outlet': {
      const iw = Math.min(w, 26 * s);
      const ih = Math.min(h, 20 * s);
      ctx.fillStyle = '#050506';
      ctx.beginPath();
      ctx.roundRect(cx - iw / 2, cy - ih / 2, iw, ih, 3 * s);
      ctx.fill();
      ctx.fillStyle = p.kind === 'c14-inlet' ? '#b9b2a0' : '#2a2c31';
      for (const dx of [-0.25, 0, 0.25]) {
        ctx.fillRect(cx + dx * iw - 1.2 * s, cy - (dx === 0 ? 4 : 1) * s, 2.4 * s, 5 * s);
      }
      break;
    }
    default:
      break;
  }
  if (showNumber) {
    ctx.fillStyle = '#c8ced6';
    ctx.font = `600 ${Math.round(4.2 * s)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const above = p.yMm > faceHmm / 2;
    ctx.fillText(showNumber, cx, above ? cy - h * 0.43 : cy + h * 0.43);
  }
}

function portNumber(model: DeviceModel, p: PortModel): string | null {
  if (model.kind === 'switch' && p.kind === 'rj45' && p.role === 'network')
    return p.name.split('/').pop() ?? null;
  if (model.kind === 'patch-panel') return p.name.replace(/^P0?/, '');
  if (model.kind === 'pdu') return p.name.replace('OUT', '');
  if (p.role === 'mgmt' || p.role === 'power-in' || model.kind === 'server') return p.label;
  return null;
}

/** Face texture for a device: ports, inlets, button and printed markings. */
export function faceTexture(
  model: DeviceModel,
  face: 'front' | 'back',
  hostname: string,
): CanvasTexture {
  const key = `face|${model.id}|${face}|${hostname}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const hMm = faceHeightM(model) * 1000;
  // Pixels per mm: high enough to read port numbers when zoomed in, small enough for phones.
  const s = model.kind === 'pdu' ? 2 : 4;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(model.widthMm * s);
  canvas.height = Math.round(hMm * s);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, shade(model.colour, 18));
    grad.addColorStop(1, shade(model.colour, -8));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = shade(model.colour, 40);
    ctx.lineWidth = s;
    ctx.strokeRect(s / 2, s / 2, canvas.width - s, canvas.height - s);

    if (model.kind === 'server' && face === 'front') {
      // Drive bays.
      ctx.fillStyle = shade(model.colour, -14);
      for (let i = 0; i < 8; i++) ctx.fillRect((60 + i * 38) * s, 12 * s, 34 * s, hMm * s - 24 * s);
      ctx.fillStyle = shade(model.colour, 30);
      for (let i = 0; i < 8; i++) ctx.fillRect((62 + i * 38) * s, (hMm - 18) * s, 6 * s, 3 * s);
    }
    if (model.kind === 'server' && face === 'back') {
      // PSU bays and vents.
      ctx.fillStyle = shade(model.colour, -16);
      ctx.fillRect(16 * s, 8 * s, 72 * s, hMm * s - 16 * s);
      ctx.fillRect(376 * s, 8 * s, 72 * s, hMm * s - 16 * s);
      ctx.strokeStyle = shade(model.colour, -24);
      for (let x = 110; x < 170; x += 5) {
        ctx.beginPath();
        ctx.moveTo(x * s, 14 * s);
        ctx.lineTo(x * s, (hMm - 14) * s);
        ctx.stroke();
      }
    }
    if (model.kind === 'pdu') {
      ctx.fillStyle = '#3a3f47';
      ctx.fillRect(6 * s, 40 * s, (model.widthMm - 12) * s, 120 * s);
      ctx.fillStyle = '#7fe0a0';
      ctx.font = `700 ${Math.round(9 * s)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('A', (model.widthMm / 2) * s, 100 * s);
    }

    for (const p of model.ports) {
      if (p.face !== face) continue;
      drawPort(ctx, p, s, hMm, portNumber(model, p));
    }

    if (model.button && model.button.face === face) {
      const bx = model.button.xMm * s;
      const by = (hMm - model.button.yMm) * s;
      ctx.fillStyle = '#0d0f12';
      ctx.beginPath();
      ctx.arc(bx, by, 5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9aa3ad';
      ctx.lineWidth = s * 0.8;
      ctx.beginPath();
      ctx.arc(bx, by, 2.6 * s, -Math.PI * 0.35, Math.PI * 1.35);
      ctx.moveTo(bx, by - 3.4 * s);
      ctx.lineTo(bx, by - 0.6 * s);
      ctx.stroke();
    }

    if (model.kind === 'blank') {
      // Quarter-turn fasteners and a faint printed height.
      ctx.fillStyle = '#8d949d';
      for (const x of [10, model.widthMm - 10])
        for (const y of model.heightU > 1 ? [12, hMm - 12] : [hMm / 2]) {
          ctx.beginPath();
          ctx.arc(x * s, y * s, 3.5 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      ctx.font = `600 ${Math.round(9 * s)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${model.heightU}U BLANK`, canvas.width / 2, canvas.height / 2);
    }

    // Printed hostname on the front, model name on the back.
    if (model.kind !== 'pdu' && model.kind !== 'blank') {
      ctx.fillStyle = '#e8ecf1';
      ctx.font = `700 ${Math.round(Math.min(hMm * 0.22, 9) * s)}px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const text = face === 'front' ? hostname : model.name.replace(/\s*\(.+\)$/, '');
      const x =
        model.kind === 'switch'
          ? 6 * s
          : model.kind === 'server' && face === 'back'
            ? 176 * s
            : 8 * s;
      const y = model.kind === 'switch' || model.kind === 'patch-panel' ? 2 * s : 3 * s;
      if (model.kind !== 'switch' || face === 'back') ctx.fillText(text, x, y);
    }
  }
  const tex = finish(canvas);
  cache.set(key, tex);
  return tex;
}

/** Floor tile grid for the raised floor. */
export function floorTexture(): CanvasTexture {
  const key = 'floor';
  const cached = cache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#c9ced4';
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = '#a9b0b8';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 62, 62);
  }
  const tex = finish(c);
  cache.set(key, tex);
  return tex;
}
