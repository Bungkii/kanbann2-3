'use client';

import { anton, kanit, serifThai, spaceMono } from './fonts';
import { numberToDotGrid, TH_MONTHS_SHORT, type WrappedStats } from './stats';

const INK = '#231f1a';
const BLUE = '#3f51e0';
const RED = '#f2707a';
const CREAM = '#f3efe4';
const MAT = '#4e9a62';

const W = 1080;
const H = 1350;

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

  // ── Mat background with grid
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

  // ── Card
  const cx = 84;
  const cy = 96;
  const cw = W - cx * 2;
  const ch = H - cy * 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 30, 0, 0.45)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 26;
  ctx.fillStyle = CREAM;
  roundRect(ctx, cx, cy, cw, ch, 26);
  ctx.fill();
  ctx.restore();

  const px = cx + 64;
  const innerW = cw - 128;
  ctx.textBaseline = 'alphabetic';

  // ── Header
  ctx.fillStyle = INK;
  ctx.font = `700 24px ${fMono}`;
  ctx.textAlign = 'left';
  ctx.fillText('PRIMJA WRAPPED', px, cy + 84);
  ctx.textAlign = 'right';
  ctx.fillText(`M.2/3 · ${stats.year}`, px + innerW, cy + 84);
  ctx.fillStyle = 'rgba(35,31,26,0.15)';
  ctx.fillRect(px, cy + 108, innerW, 2);

  // ── Nickname (blue with red offset)
  ctx.textAlign = 'left';
  const nameSize = fitText(ctx, nickname, '900', fKanit, 120, innerW);
  ctx.font = `900 ${nameSize}px ${fKanit}`;
  ctx.fillStyle = RED;
  ctx.fillText(nickname, px + 7, cy + 108 + nameSize + 30 + 7);
  ctx.fillStyle = BLUE;
  ctx.fillText(nickname, px, cy + 108 + nameSize + 30);

  // ── Dot-matrix done number
  const fieldTop = cy + 108 + nameSize + 60;
  const fieldH = 260;
  const grid = numberToDotGrid(stats.done);
  const cols = grid[0].length;
  const step = Math.min(innerW / (cols + 4), fieldH / 9);
  const gridW = step * cols;
  const startX = px + (innerW - gridW) / 2 + step / 2;
  const startY = fieldTop + (fieldH - step * 7) / 2 + step / 2;
  // background dot field
  ctx.fillStyle = 'rgba(35,31,26,0.28)';
  for (let y = fieldTop + step / 2; y < fieldTop + fieldH; y += step / 1.6) {
    for (let x = px + step / 3; x < px + innerW; x += step / 1.6) {
      ctx.beginPath();
      ctx.arc(x, y, step * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = INK;
  grid.forEach((row, r) =>
    row.forEach((on, c) => {
      if (!on) return;
      ctx.beginPath();
      ctx.arc(startX + c * step, startY + r * step, step * 0.4, 0, Math.PI * 2);
      ctx.fill();
    })
  );

  // ── Caption
  let y = fieldTop + fieldH + 56;
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = `600 44px ${fSerif}`;
  ctx.fillText(`งานที่ทำเสร็จ จากทั้งหมด ${stats.total} งาน`, px + innerW / 2, y);

  // ── Three stats
  y += 36;
  ctx.fillStyle = 'rgba(35,31,26,0.15)';
  ctx.fillRect(px, y, innerW, 2);
  const colW = innerW / 3;
  const statItems = [
    { label: 'ทำเสร็จ', value: String(stats.done), color: BLUE },
    { label: 'ยังไม่ทำ', value: String(stats.notDone), color: RED },
    { label: 'อัตราส่ง', value: `${stats.rate}%`, color: INK },
  ];
  statItems.forEach((s, i) => {
    const x = px + colW * i + colW / 2;
    ctx.fillStyle = s.color;
    ctx.font = `400 96px ${fAnton}`;
    ctx.fillText(s.value, x, y + 110);
    ctx.fillStyle = 'rgba(35,31,26,0.65)';
    ctx.font = `400 30px ${fKanit}`;
    ctx.fillText(s.label, x, y + 150);
  });

  // ── Persona stamp
  y += 200;
  ctx.save();
  ctx.translate(px + innerW / 2, y + 40);
  ctx.rotate((-3 * Math.PI) / 180);
  ctx.strokeStyle = RED;
  ctx.lineWidth = 6;
  const title = `คุณคือ "${stats.persona.title}"`;
  const tSize = fitText(ctx, title, '900', fKanit, 52, innerW - 120);
  ctx.font = `900 ${tSize}px ${fKanit}`;
  const tw = ctx.measureText(title).width + 70;
  roundRect(ctx, -tw / 2, -46, tw, 92, 18);
  ctx.stroke();
  ctx.fillStyle = RED;
  ctx.textAlign = 'center';
  ctx.fillText(title, 0, tSize / 2.8);
  ctx.restore();

  // ── Month mini bars
  y += 110;
  const barArea = innerW;
  const bw = barArea / 12;
  const maxDone = Math.max(1, ...stats.months.map((m) => m.done));
  stats.months.forEach((m, i) => {
    const h = m.done ? 14 + (m.done / maxDone) * 70 : 6;
    const x = px + bw * i + bw * 0.2;
    ctx.fillStyle = i === stats.bestMonth ? BLUE : m.done ? INK : 'rgba(35,31,26,0.15)';
    roundRect(ctx, x, y + 84 - h, bw * 0.6, h, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(35,31,26,0.6)';
    ctx.font = `400 20px ${fKanit}`;
    ctx.textAlign = 'center';
    ctx.fillText(TH_MONTHS_SHORT[i], px + bw * i + bw / 2, y + 116);
  });

  // ── Footer
  ctx.fillStyle = 'rgba(35,31,26,0.55)';
  ctx.font = `700 22px ${fMono}`;
  ctx.textAlign = 'center';
  ctx.fillText('primjaa.bungkii.app/wrapped', W / 2, cy + ch - 44);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image export failed'))), 'image/png')
  );
}
