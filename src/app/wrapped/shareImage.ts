'use client';

import { anton, kanit, serifThai, spaceMono } from './fonts';
import { numberToDotGrid, TH_MONTHS_SHORT, type WrappedStats } from './stats';

const INK = '#231f1a';
const BLUE = '#3f51e0';
const RED = '#f2707a';
const CREAM = '#f3efe4';
const MAT = '#4e9a62';

const W = 1080;
const H = 1920; // story size: fits IG / LINE / TikTok stories

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Shrinks the font until the text fits maxWidth. Returns the size used. */
function fitText(ctx: CanvasRenderingContext2D, text: string, weight: string, family: string, start: number, maxWidth: number) {
  let size = start;
  do {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 4;
  } while (size > 20);
  return size;
}

async function ensureFonts() {
  if (typeof document === 'undefined' || !document.fonts) return;
  const loads = [
    `400 200px ${anton.style.fontFamily}`,
    `900 96px ${kanit.style.fontFamily}`,
    `600 40px ${kanit.style.fontFamily}`,
    `400 40px ${kanit.style.fontFamily}`,
    `600 40px ${serifThai.style.fontFamily}`,
    `700 24px ${spaceMono.style.fontFamily}`,
  ];
  await Promise.all(loads.map((f) => document.fonts.load(f, 'งานABC123').catch(() => undefined)));
}

function rng(seed: number) {
  let x = seed * 9301 + 49297;
  return () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
}

/** Soft leaf shadows falling across the mat. */
function drawLeaves(ctx: CanvasRenderingContext2D) {
  const leaf = new Path2D('M0 0 C 14 -15, 44 -15, 62 0 C 44 15, 14 15, 0 0 Z');
  const r = rng(3);
  const branches: [number, number, number, number][] = [
    [-40, 120, 30, 620],
    [1120, 260, 155, 640],
    [-60, 1300, -28, 560],
    [1130, 1500, 205, 520],
    [520, -60, 95, 300],
  ];
  ctx.save();
  ctx.globalAlpha = 0.34;
  ctx.globalCompositeOperation = 'multiply';
  if ('filter' in ctx) ctx.filter = 'blur(10px)';
  ctx.fillStyle = '#0b3317';
  ctx.strokeStyle = '#0b3317';
  ctx.lineWidth = 7;
  for (const [x0, y0, ang, len] of branches) {
    const rad = (ang * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + Math.cos(rad) * len, y0 + Math.sin(rad) * len);
    ctx.stroke();
    const n = Math.round(len / 46);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const bend = Math.sin(t * Math.PI) * 40;
      const x = x0 + Math.cos(rad) * len * t - Math.sin(rad) * bend;
      const y = y0 + Math.sin(rad) * len * t + Math.cos(rad) * bend;
      const side = i % 2 ? 1 : -1;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(((ang + side * (40 + r() * 30)) * Math.PI) / 180);
      const sc = (1.3 + r() * 1.1) * (1 - t * 0.3);
      ctx.scale(sc, sc);
      ctx.fill(leaf);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Splits Thai text (no spaces) into two balanced lines on word boundaries. */
function splitTwoLines(text: string): string[] {
  const words =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? [...new Intl.Segmenter('th', { granularity: 'word' }).segment(text)].map((w) => w.segment)
      : text.split(/(\s+)/);
  if (words.length < 2) return [text];
  let best = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const diff = Math.abs(words.slice(0, i).join('').length - words.slice(i).join('').length);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  }
  return [words.slice(0, best).join('').trim(), words.slice(best).join('').trim()];
}

export async function renderShareImage(stats: WrappedStats, nickname: string): Promise<Blob> {
  await ensureFonts();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  const fKanit = kanit.style.fontFamily;
  const fAnton = anton.style.fontFamily;
  const fSerif = serifThai.style.fontFamily;
  const fMono = spaceMono.style.fontFamily;

  // ── Mat: green, grid, diagonal guides, sunlight, leaves, vignette
  ctx.fillStyle = MAT;
  ctx.fillRect(0, 0, W, H);
  for (let x = 0; x <= W; x += 54) {
    ctx.fillStyle = x % 270 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.09)';
    ctx.fillRect(x, 0, 1.5, H);
  }
  for (let y = 0; y <= H; y += 54) {
    ctx.fillStyle = y % 270 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.09)';
    ctx.fillRect(0, y, W, 1.5);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, W);
  ctx.moveTo(W, H - W);
  ctx.lineTo(0, H);
  ctx.stroke();
  const sun = ctx.createRadialGradient(W * 0.4, H * 0.42, 0, W * 0.4, H * 0.42, W * 0.7);
  sun.addColorStop(0, 'rgba(255,246,205,0.28)');
  sun.addColorStop(1, 'rgba(255,246,205,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);
  drawLeaves(ctx);
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.72);
  vig.addColorStop(0, 'rgba(0,25,8,0)');
  vig.addColorStop(1, 'rgba(0,25,8,0.45)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // ── Top label
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.font = `700 26px ${fMono}`;
  const label = `PRIMJA WRAPPED ${stats.year}`;
  const lw = ctx.measureText(label).width + 64;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  roundRect(ctx, (W - lw) / 2, 92, lw, 58, 29);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(label, W / 2, 130);

  // ── Passport page (slightly tilted, on a blue cover edge)
  const cx = 96;
  const cy = 210;
  const cw = W - cx * 2;
  const ch = 1520;
  ctx.save();
  ctx.translate(W / 2, cy + ch / 2);
  ctx.rotate((-1.2 * Math.PI) / 180);
  ctx.translate(-W / 2, -(cy + ch / 2));
  ctx.save();
  ctx.shadowColor = 'rgba(0, 30, 0, 0.5)';
  ctx.shadowBlur = 70;
  ctx.shadowOffsetY = 34;
  ctx.fillStyle = '#33449a';
  roundRect(ctx, cx - 14, cy - 14, cw + 28, ch + 28, 30);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = CREAM;
  roundRect(ctx, cx, cy, cw, ch, 20);
  ctx.fill();

  const px = cx + 70;
  const innerW = cw - 140;

  // Header
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = `400 74px ${fAnton}`;
  ctx.fillText('HOMEWORK', px, cy + 130);
  ctx.fillText('PASSPORT', px, cy + 206);
  ctx.font = `700 24px ${fMono}`;
  ctx.fillStyle = 'rgba(35,31,26,0.6)';
  ctx.fillText(`M.2/3 · ${stats.year}`, px, cy + 252);
  ctx.fillStyle = 'rgba(35,31,26,0.15)';
  ctx.fillRect(px, cy + 282, innerW, 2);

  // Dot-matrix done number in a dotted field
  const fieldTop = cy + 320;
  const fieldH = 420;
  ctx.fillStyle = 'rgba(35,31,26,0.22)';
  for (let y = fieldTop + 14; y < fieldTop + fieldH; y += 28) {
    for (let x = px + 14; x < px + innerW; x += 28) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const grid = numberToDotGrid(stats.done);
  const cols = grid[0].length;
  const step = Math.min((innerW - 60) / cols, (fieldH - 60) / 7);
  const sx = px + (innerW - step * cols) / 2 + step / 2;
  const sy = fieldTop + (fieldH - step * 7) / 2 + step / 2;
  ctx.fillStyle = INK;
  grid.forEach((row, r) =>
    row.forEach((on, c) => {
      if (!on) return;
      ctx.beginPath();
      ctx.arc(sx + c * step, sy + r * step, step * 0.42, 0, Math.PI * 2);
      ctx.fill();
    })
  );

  let y = fieldTop + fieldH + 76;
  ctx.textAlign = 'center';
  ctx.font = `600 54px ${fSerif}`;
  ctx.fillText('งานที่ทำเสร็จ.', px + innerW / 2, y);
  ctx.font = `400 32px ${fKanit}`;
  ctx.fillStyle = 'rgba(35,31,26,0.65)';
  ctx.fillText(`จากทั้งหมด ${stats.total} งาน`, px + innerW / 2, y + 52);

  // Three stats
  y += 100;
  ctx.fillStyle = 'rgba(35,31,26,0.15)';
  ctx.fillRect(px, y, innerW, 2);
  const colW = innerW / 3;
  [
    { label: 'ทำเสร็จ', value: String(stats.done), color: BLUE },
    { label: 'ยังไม่ทำ', value: String(stats.notDone), color: RED },
    { label: 'อัตราส่ง', value: `${stats.rate}%`, color: INK },
  ].forEach((s, i) => {
    const x = px + colW * i + colW / 2;
    ctx.fillStyle = s.color;
    ctx.font = `400 112px ${fAnton}`;
    ctx.fillText(s.value, x, y + 132);
    ctx.fillStyle = 'rgba(35,31,26,0.65)';
    ctx.font = `400 32px ${fKanit}`;
    ctx.fillText(s.label, x, y + 176);
  });
  ctx.fillStyle = 'rgba(35,31,26,0.15)';
  ctx.fillRect(px, y + 210, innerW, 2);

  // Month bars
  y += 250;
  const bw = innerW / 12;
  const maxDone = Math.max(1, ...stats.months.map((m) => m.done));
  stats.months.forEach((m, i) => {
    const h = m.done ? 16 + (m.done / maxDone) * 96 : 8;
    ctx.fillStyle = i === stats.bestMonth ? BLUE : m.done ? INK : 'rgba(35,31,26,0.15)';
    roundRect(ctx, px + bw * i + bw * 0.2, y + 112 - h, bw * 0.6, h, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(35,31,26,0.6)';
    ctx.font = `400 22px ${fKanit}`;
    ctx.fillText(TH_MONTHS_SHORT[i], px + bw * i + bw / 2, y + 148);
  });

  // MRZ strip
  const mrzY = cy + ch - 120;
  ctx.fillStyle = 'rgba(35,31,26,0.05)';
  roundRect(ctx, px, mrzY, innerW, 80, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(35,31,26,0.7)';
  ctx.font = `700 22px ${fMono}`;
  ctx.textAlign = 'left';
  ctx.fillText(`P<M23<<WRAPPED<${stats.year}<<${stats.done}D<<${stats.total}T`.padEnd(48, '<').slice(0, 48), px + 22, mrzY + 34);
  ctx.fillText('PRIMJAA.BUNGKII.APP/WRAPPED'.padEnd(48, '<').slice(0, 48), px + 22, mrzY + 64);

  // Persona rubber stamp over the dot field
  ctx.save();
  ctx.translate(px + innerW - 150, cy + ch - 330);
  ctx.rotate((-12 * Math.PI) / 180);
  ctx.globalAlpha = 0.88;
  ctx.strokeStyle = RED;
  ctx.fillStyle = RED;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, 150, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 132, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `700 20px ${fMono}`;
  ctx.fillText('CLASS OF M.2/3', 0, -70);
  ctx.fillText(`${stats.rate}% · ${stats.year}`, 0, 92);
  const lines = splitTwoLines(stats.persona.title);
  lines.forEach((ln, i) => {
    const size = fitText(ctx, ln, '900', fKanit, 50, 220);
    ctx.font = `900 ${size}px ${fKanit}`;
    ctx.fillText(ln, 0, (lines.length === 1 ? 16 : -6 + i * (size + 6)));
  });
  ctx.restore();
  ctx.restore(); // page tilt

  // HELLO sticker
  ctx.save();
  ctx.translate(W - 250, 250);
  ctx.rotate((8 * Math.PI) / 180);
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = RED;
  roundRect(ctx, -150, -100, 300, 200, 22);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = `400 50px ${fAnton}`;
  ctx.fillText('HELLO', 0, -38);
  ctx.font = `400 20px ${fSerif}`;
  ctx.fillText('my name is', 0, -12);
  roundRect(ctx, -132, 4, 264, 82, 12);
  ctx.fill();
  ctx.fillStyle = INK;
  const ns = fitText(ctx, nickname, '900', fKanit, 52, 240);
  ctx.font = `900 ${ns}px ${fKanit}`;
  ctx.fillText(nickname, 0, 45 + ns / 2.8);
  ctx.restore();

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.textAlign = 'center';
  ctx.font = `600 30px ${fKanit}`;
  ctx.fillText('ดู Wrapped ของคุณ → primjaa.bungkii.app/wrapped', W / 2, H - 84);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image export failed'))), 'image/png')
  );
}
