'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight, Download, Share2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import styles from './wrapped.module.css';
import { computeWrappedStats, type CompletionInfo, type WrappedStats, type WrappedTask } from './stats';
import { BLUE, CountUp, CREAM, DotNumber, INK, PAGE_LABELS, PAGE_ORDER, RED, type WrappedStudent } from './Pages';
import { renderShareImage } from './shareImage';

type Step =
  | { kind: 'cover' }
  | { kind: 'pages'; pages: number[] }
  | { kind: 'final' };

const fontAnton: CSSProperties = { fontFamily: 'var(--font-wr-anton), var(--font-wr-kanit), sans-serif' };
const fontKanit: CSSProperties = { fontFamily: 'var(--font-wr-kanit), sans-serif' };
const fontSerif: CSSProperties = { fontFamily: 'var(--font-wr-serif), serif' };
const fontMono: CSSProperties = { fontFamily: 'var(--font-wr-mono), ui-monospace, monospace' };

const noopSubscribe = () => () => {};

type Flip = { from: number; to: number; dir: 1 | -1 };
const FLIP_MS = 780;

// Single passport page: width / height
const PAGE_RATIO = 0.7;
const SPREAD_W = `min(94vw, 1120px, calc((100dvh - 190px) * ${PAGE_RATIO * 2}))`;
const SINGLE_W = `min(94vw, 520px, calc((100dvh - 150px) * ${PAGE_RATIO}))`;

function useIsWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px) and (min-height: 560px)');
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return wide;
}

// ─────────────────────────────── Scene decoration ───────────────────────────────
/** Deterministic pseudo-random so server and client draw the same leaves. */
function rng(seed: number) {
  let x = seed * 9301 + 49297;
  return () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
}

const LEAF = 'M0 0 C 14 -15, 44 -15, 62 0 C 44 15, 14 15, 0 0 Z';

/** Branches entering from the edges, leaves alternating along each stem. */
function LeafBranches({ seed }: { seed: number }) {
  const r = rng(seed);
  // [startX, startY, angle°, length] in a 1000×700 box
  const branches: [number, number, number, number][] = [
    [-20, 40, 28, 420],
    [-30, 520, -22, 360],
    [1020, 60, 150, 460],
    [1030, 470, 200, 380],
    [560, -30, 100, 260],
    [300, 730, -75, 240],
  ];
  return (
    <svg viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice">
      {branches.map(([x0, y0, ang, len], b) => {
        const rad = (ang * Math.PI) / 180;
        const leaves = [];
        const n = Math.round(len / 34);
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          const bend = Math.sin(t * Math.PI) * 30;
          const x = x0 + Math.cos(rad) * len * t - Math.sin(rad) * bend;
          const y = y0 + Math.sin(rad) * len * t + Math.cos(rad) * bend;
          const side = i % 2 ? 1 : -1;
          const la = ang + side * (38 + r() * 30);
          const sc = (0.9 + r() * 0.9) * (1 - t * 0.35);
          leaves.push(<path key={i} d={LEAF} fill="currentColor" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${la.toFixed(1)}) scale(${sc.toFixed(2)})`} />);
        }
        const ex = x0 + Math.cos(rad) * len;
        const ey = y0 + Math.sin(rad) * len;
        return (
          <g key={b}>
            <path d={`M${x0} ${y0} Q ${(x0 + ex) / 2 - Math.sin(rad) * 30} ${(y0 + ey) / 2 + Math.cos(rad) * 30} ${ex} ${ey}`} stroke="currentColor" strokeWidth="5" fill="none" />
            {leaves}
          </g>
        );
      })}
    </svg>
  );
}

function MatGuides() {
  return (
    <svg aria-hidden="true" className={styles.matGuides} viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice">
      <g stroke="currentColor" fill="none" strokeWidth="1.2">
        <line x1="0" y1="0" x2="700" y2="700" />
        <line x1="1000" y1="0" x2="300" y2="700" />
        <line x1="0" y1="700" x2="404" y2="0" strokeDasharray="6 8" />
        <line x1="1000" y1="700" x2="596" y2="0" strokeDasharray="6 8" />
        <path d="M 0 120 A 120 120 0 0 0 120 0" />
        <path d="M 0 200 A 200 200 0 0 0 200 0" strokeDasharray="3 6" />
        <path d="M 1000 580 A 120 120 0 0 0 880 700" />
        <path d="M 1000 500 A 200 200 0 0 0 800 700" strokeDasharray="3 6" />
      </g>
      <g fill="currentColor" style={{ fontFamily: 'var(--font-wr-mono), monospace', fontSize: 11, fontWeight: 700 }}>
        <text x="132" y="18">45°</text>
        <text x="830" y="690">60°</text>
        <text x="40" y="690" opacity="0.8">SELF-HEALING · A2 · PRIMJA M.2/3</text>
      </g>
    </svg>
  );
}
function MatDecor() {
  return (
    <>
      <div aria-hidden="true" className={`${styles.rulerX} top-[2.5%] hidden md:flex`}>
        {Array.from({ length: 24 }, (_, i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
      <div aria-hidden="true" className={`${styles.rulerX} bottom-[2.5%] hidden md:flex`} style={{ borderBottom: 'none', borderTop: '1px solid rgba(255,255,255,0.35)', backgroundPosition: 'top' }}>
        {Array.from({ length: 24 }, (_, i) => (
          <span key={i} className="pt-[6px]">{i + 1}</span>
        ))}
      </div>
      <div aria-hidden="true" className={`${styles.rulerY} left-[1.2%] hidden md:flex`}>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
      <div aria-hidden="true" className={`${styles.rulerY} right-[1.2%] hidden md:flex`}>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
      <MatGuides />
      <div aria-hidden="true" className={styles.sun} />
      <div aria-hidden="true" className={`${styles.leafLayer} ${styles.leafFar}`}>
        <LeafBranches seed={7} />
      </div>
      <div aria-hidden="true" className={`${styles.leafLayer} ${styles.leafNear}`}>
        <LeafBranches seed={1} />
      </div>
      <div aria-hidden="true" className={styles.vignette} />
    </>
  );
}

function Postcard({ label }: { label: string }) {
  return (
    <div
      aria-hidden="true"
      className="absolute -top-[5.5%] left-[12%] w-[34%] rounded-[3px] px-[4%] py-[2.5%] shadow-md"
      style={{
        transform: 'rotate(-2deg)',
        background: `linear-gradient(180deg, ${CREAM} 55%, #b9d3e8 56%, #e8d6b0 100%)`,
        zIndex: 0,
      }}
    >
      <span style={{ ...fontSerif, fontSize: 'clamp(9px, 1.6vw, 14px)', color: INK }}>{label}</span>
    </div>
  );
}

// ─────────────────────────────── Covers ───────────────────────────────
function FrontCover({ year, nickname, total }: { year: number; nickname: string; total: number }) {
  return (
    <div className={`${styles.leather} ${styles.page} relative h-full w-full rounded-l-[2%] rounded-r-[7%] text-[#f3efe4]`}>
      <div className={styles.stitch} />
      {/* Spine band */}
      <div className="absolute inset-y-0 left-[4%] w-[2.2%] bg-black/25" />
      <div className="absolute inset-0 flex flex-col items-center px-[12%] pt-[9%] pb-[8%]">
        <div className="flex w-full items-start justify-between" style={{ ...fontMono, fontSize: '2.6cqw', fontWeight: 700 }}>
          <span>ม.2/3</span>
          <span>{year}</span>
        </div>
        <h1 className="-mt-[4%] text-center leading-[0.95]" style={{ ...fontAnton, fontSize: '11cqw', letterSpacing: '0.01em' }}>
          HOMEWORK
          <br />
          PASSPORT
        </h1>
        <div className="flex-1 flex items-center justify-center">
          <div style={{ filter: 'drop-shadow(0 0.6cqw 0 rgba(0,0,0,0.25))' }}>
            <DotNumber value={total} dot={total >= 100 ? 2.8 : 3.6} color="#c9d4ff" gap={0.3} />
          </div>
        </div>
        <p className="text-center" style={{ ...fontKanit, fontSize: '4cqw', fontWeight: 600 }}>
          {nickname}
        </p>
      </div>
    </div>
  );
}

function BackCover() {
  return (
    <div className={`${styles.leather} ${styles.page} relative h-full w-full rounded-r-[2%] rounded-l-[7%]`}>
      <div className={styles.stitch} />
      <div className="absolute inset-y-0 right-[4%] w-[2.2%] bg-black/25" />
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          className="flex aspect-square w-[22cqw] items-center justify-center rounded-full"
          style={{ background: 'rgba(20,28,80,0.45)', boxShadow: 'inset 0 0.6cqw 1cqw rgba(0,0,0,0.35)' }}
        >
          <span style={{ ...fontAnton, fontSize: '8cqw', color: 'rgba(20,28,80,0.9)' }}>2/3</span>
        </div>
      </div>
      <p
        className="absolute bottom-[8%] w-full text-center"
        style={{ ...fontMono, fontSize: '2.3cqw', letterSpacing: '0.3em', color: 'rgba(243,239,228,0.55)', fontWeight: 700 }}
      >
        HOMEWORK PASSPORT · M.2/3
      </p>
    </div>
  );
}

function NameSticker({ nickname }: { nickname: string }) {
  return (
    <div
      aria-hidden="true"
      className="absolute -right-[4%] -top-[7%] z-20 w-[22%] rounded-[1.2cqw] p-[0.8cqw] shadow-[0_1cqw_2cqw_rgba(0,0,0,0.35)]"
      style={{ background: RED, transform: 'rotate(8deg)' }}
    >
      <p className="text-center leading-none text-white" style={{ ...fontAnton, fontSize: '2.6cqw', paddingTop: '0.6cqw' }}>
        HELLO
      </p>
      <p className="text-center text-white/90" style={{ ...fontSerif, fontSize: '1.1cqw' }}>
        my name is
      </p>
      <div className="mt-[0.5cqw] rounded-[0.6cqw] bg-white px-[1cqw] py-[1.4cqw] text-center">
        <span className="block truncate" style={{ ...fontKanit, fontSize: '2.8cqw', fontWeight: 800, color: INK, transform: 'rotate(-4deg)' }}>
          {nickname}
        </span>
      </div>
    </div>
  );
}

// ─────────────────────────────── Book with 3D page turns ───────────────────────────────
function PageFace({ p, stats, student, radius }: { p: number; stats: WrappedStats; student: WrappedStudent; radius?: string }) {
  const PageComp = PAGE_ORDER[p];
  return (
    <div className={`${styles.pageBox} relative h-full w-full overflow-hidden`} style={{ borderRadius: radius }}>
      <PageComp stats={stats} student={student} />
    </div>
  );
}

const LEFT_R = '2% 0 0 2% / 1.4% 0 0 1.4%';
const RIGHT_R = '0 2% 2% 0 / 0 1.4% 1.4% 0';
const flipEase = [0.45, 0.05, 0.25, 1] as const;

/** Shade that darkens a face as it lifts off the page. */
function FlipShade({ from, to, peak }: { from: 'left' | 'right'; to: number; peak: number }) {
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10"
      style={{ background: `linear-gradient(to ${from === 'left' ? 'right' : 'left'}, rgba(0,0,0,${peak}), rgba(0,0,0,0) 70%)` }}
      initial={{ opacity: to === 1 ? 0 : 1 }}
      animate={{ opacity: [to === 1 ? 0 : 1, 1, to] }}
      transition={{ duration: FLIP_MS / 1000, ease: 'easeInOut' }}
    />
  );
}

function Book({
  step,
  flip,
  steps,
  stats,
  student,
}: {
  step: { kind: 'pages'; pages: number[] };
  flip: Flip | null;
  steps: Step[];
  stats: WrappedStats;
  student: WrappedStudent;
}) {
  const fromStep = flip ? steps[flip.from] : null;
  const fromPages = fromStep && fromStep.kind === 'pages' ? fromStep.pages : null;
  const two = step.pages.length === 2;

  // What lies flat under the turning leaf
  let base = step.pages;
  if (flip && fromPages && two) base = flip.dir === 1 ? [fromPages[0], step.pages[1]] : [step.pages[0], fromPages[1]];
  if (flip && fromPages && !two && flip.dir === -1) base = fromPages;

  let leaf: React.ReactNode = null;
  if (flip && fromPages) {
    const t = { duration: FLIP_MS / 1000, ease: flipEase };
    if (two) {
      const fwd = flip.dir === 1;
      const front = fwd ? fromPages[1] : fromPages[0];
      const back = fwd ? step.pages[0] : step.pages[1];
      leaf = (
        <motion.div
          key={`leaf-${flip.from}-${flip.to}`}
          className="absolute top-0 bottom-0 z-30 w-1/2"
          style={{ left: fwd ? '50%' : 0, transformOrigin: fwd ? 'left center' : 'right center', transformStyle: 'preserve-3d' }}
          initial={{ rotateY: 0 }}
          animate={{ rotateY: fwd ? -180 : 180 }}
          transition={t}
        >
          <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
            <PageFace p={front} stats={stats} student={student} radius={fwd ? RIGHT_R : LEFT_R} />
            <FlipShade from={fwd ? 'left' : 'right'} to={0.6} peak={0.35} />
          </div>
          <div
            className="absolute inset-0"
            style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
          >
            <PageFace p={back} stats={stats} student={student} radius={fwd ? LEFT_R : RIGHT_R} />
            <FlipShade from={fwd ? 'right' : 'left'} to={0} peak={0.3} />
          </div>
        </motion.div>
      );
    } else {
      // Phone: the page lifts away on its left edge (or drops back in)
      const fwd = flip.dir === 1;
      const p = fwd ? fromPages[0] : step.pages[0];
      leaf = (
        <motion.div
          key={`leaf-${flip.from}-${flip.to}`}
          className="absolute inset-0 z-30"
          style={{ transformOrigin: 'left center', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', boxShadow: '18px 0 40px -10px rgba(0,0,0,0.45)' }}
          initial={{ rotateY: fwd ? 0 : -115 }}
          animate={{ rotateY: fwd ? -115 : 0 }}
          transition={t}
        >
          <PageFace p={p} stats={stats} student={student} radius="1.2%" />
          <FlipShade from="left" to={fwd ? 0.8 : 0} peak={0.4} />
        </motion.div>
      );
    }
  }

  return (
    <div className="relative" style={{ width: two ? SPREAD_W : SINGLE_W }}>
      <Postcard label="ส่งงานจาก ม.2/3" />
      {/* Page edges peeking out under the book block */}
      <div aria-hidden="true" className={styles.pageEdges} />
      <div
        className="relative z-10 rounded-[1.4%] p-[0.9%] shadow-[0_40px_70px_-25px_rgba(0,25,0,0.65)]"
        style={{ background: '#33449a', aspectRatio: String(PAGE_RATIO * step.pages.length) }}
      >
        <div className="relative flex h-full w-full" style={{ perspective: 2600, transformStyle: 'preserve-3d' }}>
          {base.map((p, i) => (
            <div key={`${i}-${p}`} className="relative h-full flex-1">
              <PageFace p={p} stats={stats} student={student} radius={!two ? '1.2%' : i === 0 ? LEFT_R : RIGHT_R} />
            </div>
          ))}
          {two && <div className={styles.fold} />}
          {leaf}
        </div>
      </div>
      {step.pages.includes(0) && !flip && (
        <motion.div
          className="pointer-events-none absolute inset-0 z-40"
          style={{ containerType: 'inline-size' }}
          initial={{ opacity: 0, scale: 1.3 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.35, type: 'spring', stiffness: 260, damping: 16 }}
        >
          <NameSticker nickname={student.nickname} />
        </motion.div>
      )}
    </div>
  );
}

// ─────────────────────────────── Final share card ───────────────────────────────
function ShareCard({
  stats,
  nickname,
  onSave,
  onShare,
  busy,
}: {
  stats: ReturnType<typeof computeWrappedStats>;
  nickname: string;
  onSave: () => void;
  onShare: () => void;
  busy: 'save' | 'share' | null;
}) {
  return (
    <div className={`${styles.page} ${styles.paper} flex h-full w-full flex-col p-[7cqw] shadow-[0_30px_60px_-20px_rgba(0,20,0,0.55)]`} style={{ background: '#efdfc4' }}>
      <div className="flex items-start justify-between gap-[4cqw]">
        <h2 className="leading-[1.1]" style={{ ...fontKanit, fontSize: '6.2cqw', fontWeight: 800 }}>
          ปีหน้าจะลุย
          <br />
          อีกกี่งาน?
        </h2>
        <p className="text-right leading-[1.1]" style={{ ...fontKanit, fontSize: '6.2cqw', fontWeight: 800 }}>
          ม.2/3
          <br />
          {stats.year + 1}
        </p>
      </div>

      <div
        className="relative my-[4cqw] flex flex-1 items-center justify-center rounded-[1cqw]"
        style={{
          backgroundImage: 'radial-gradient(rgba(35,31,26,0.35) 0.35cqw, transparent 0.4cqw)',
          backgroundSize: '3cqw 3cqw',
        }}
      >
        <motion.div
          className="flex flex-col items-center gap-[3cqw]"
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.3, type: 'spring', stiffness: 180, damping: 18 }}
        >
          <DotNumber value={stats.done} dot={stats.done >= 100 ? 3.2 : 4.2} color={INK} gap={0.28} />
          <p style={{ ...fontSerif, fontSize: '3.6cqw', fontWeight: 600 }}>
            {nickname} ทำเสร็จไป {stats.done} จาก {stats.total} งาน
          </p>
        </motion.div>
        {/* Persona stamp lands on the card */}
        <motion.div
          aria-hidden="true"
          className={`${styles.stampInk} absolute -bottom-[3cqw] -right-[2cqw] z-10 flex aspect-square w-[31cqw] flex-col items-center justify-center rounded-full text-center`}
          style={{ border: '0.8cqw solid ' + RED, outline: '0.3cqw solid ' + RED, outlineOffset: '-2.2cqw', color: RED }}
          initial={{ opacity: 0, scale: 2.2, rotate: -30 }}
          animate={{ opacity: 0.92, scale: 1, rotate: -12 }}
          transition={{ delay: 0.75, duration: 0.35, ease: [0.5, 0, 0.75, 0] }}
        >
          <span style={{ ...fontMono, fontSize: '2cqw', fontWeight: 700 }}>M.2/3 · {stats.rate}%</span>
          <span className="px-[3cqw] leading-[1.05]" style={{ ...fontKanit, fontSize: '3.7cqw', fontWeight: 900 }}>
            {stats.persona.title}
          </span>
        </motion.div>
      </div>

      <dl className="mb-[3cqw] grid grid-cols-3 text-center">
        {[
          { label: 'ทำเสร็จ', value: stats.done, color: BLUE },
          { label: 'ยังไม่ทำ', value: stats.notDone, color: RED },
          { label: 'อัตราส่ง', value: stats.rate, suffix: '%', color: INK },
        ].map((s) => (
          <div key={s.label}>
            <dd className="leading-none" style={{ ...fontAnton, fontSize: '7.4cqw', color: s.color }}>
              <CountUp value={s.value} suffix={s.suffix} delay={500} />
            </dd>
            <dt style={{ ...fontKanit, fontSize: '2.6cqw', opacity: 0.65 }}>{s.label}</dt>
          </div>
        ))}
      </dl>

      <div className="border-t pt-[3cqw]" style={{ borderColor: 'rgba(35,31,26,0.2)' }}>
        <p style={{ ...fontKanit, fontSize: '2.8cqw', opacity: 0.65 }}>
          {stats.notDone > 0 ? `ยังค้างอยู่ · ${stats.notDone} งาน` : 'ไม่มีงานค้าง · เคลียร์ครบ'}
        </p>
        <Link
          href="/kanban"
          className="mt-[1cqw] flex items-center justify-between gap-[3cqw] rounded-[1cqw] py-[1.5cqw] transition-opacity hover:opacity-70"
          style={{ ...fontKanit, fontSize: '4.6cqw', fontWeight: 600 }}
        >
          {stats.notDone > 0 ? 'ไปเคลียร์งานที่ค้าง' : 'กลับไปที่บอร์ดงาน'}
          <ArrowRight aria-hidden="true" style={{ width: '4.6cqw', height: '4.6cqw' }} />
        </Link>
      </div>

      <div className="mt-[3cqw] grid grid-cols-2 gap-[2.5cqw]">
        <button
          type="button"
          onClick={onSave}
          disabled={busy !== null}
          className="flex min-h-11 items-center justify-center gap-[2cqw] rounded-[1cqw] px-[3cqw] py-[3cqw] text-white transition-colors hover:bg-black disabled:opacity-60"
          style={{ ...fontKanit, fontSize: '3.8cqw', fontWeight: 600, background: INK }}
        >
          <Download aria-hidden="true" style={{ width: '4cqw', height: '4cqw' }} />
          {busy === 'save' ? 'กำลังสร้างรูป…' : 'บันทึกรูป'}
        </button>
        <button
          type="button"
          onClick={onShare}
          disabled={busy !== null}
          className="flex min-h-11 items-center justify-center gap-[2cqw] rounded-[1cqw] px-[3cqw] py-[3cqw] text-white transition-colors hover:brightness-95 disabled:opacity-60"
          style={{ ...fontKanit, fontSize: '3.8cqw', fontWeight: 600, background: BLUE }}
        >
          <Share2 aria-hidden="true" style={{ width: '4cqw', height: '4cqw' }} />
          {busy === 'share' ? 'กำลังเตรียม…' : 'แชร์'}
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────── Main ───────────────────────────────
export default function WrappedClient({
  tasks,
  serverCompletions,
  student,
  year,
}: {
  tasks: WrappedTask[];
  serverCompletions: Record<string, CompletionInfo>;
  student: WrappedStudent;
  year: number;
}) {
  const isWide = useIsWide();
  const [rawIndex, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [busy, setBusy] = useState<'save' | 'share' | null>(null);
  const touchX = useRef<number | null>(null);

  // Statuses saved only on this device (Kanban keeps them in localStorage).
  // Server render sees null, the client re-renders with the stored value.
  const localRaw = useSyncExternalStore(
    noopSubscribe,
    () => {
      try {
        return localStorage.getItem('personalTaskStatus');
      } catch {
        return null;
      }
    },
    () => null
  );

  useEffect(() => {
    try {
      localStorage.setItem(`primja_wrapped_seen_${year}`, '1');
    } catch {}
  }, [year]);

  const stats = useMemo(() => {
    const merged: Record<string, CompletionInfo> = { ...serverCompletions };
    let local: Record<string, string> = {};
    try {
      local = localRaw ? JSON.parse(localRaw) : {};
    } catch {}
    for (const [taskId, status] of Object.entries(local)) {
      if (!merged[taskId] && (status === 'done' || status === 'in_progress')) merged[taskId] = { status };
    }
    return computeWrappedStats(tasks, merged, year);
  }, [tasks, serverCompletions, localRaw, year]);

  const steps: Step[] = useMemo(() => {
    const list: Step[] = [{ kind: 'cover' }];
    const n = PAGE_ORDER.length;
    if (isWide) for (let i = 0; i < n; i += 2) list.push({ kind: 'pages', pages: [i, i + 1] });
    else for (let i = 0; i < n; i++) list.push({ kind: 'pages', pages: [i] });
    list.push({ kind: 'final' });
    return list;
  }, [isWide]);

  // Phone layout has more steps than the spread layout: clamp when switching
  const index = Math.min(rawIndex, steps.length - 1);

  const [flip, setFlip] = useState<Flip | null>(null);
  const flipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const go = useCallback(
    (delta: number) => {
      if (flipTimer.current) return; // let the current page finish turning
      const next = Math.max(0, Math.min(steps.length - 1, index + delta));
      if (next === index) return;
      setDir(delta);
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduce && steps[index].kind === 'pages' && steps[next].kind === 'pages') {
        setFlip({ from: index, to: next, dir: delta > 0 ? 1 : -1 });
        flipTimer.current = setTimeout(() => {
          flipTimer.current = null;
          setFlip(null);
        }, FLIP_MS + 40);
      }
      setIndex(next);
    },
    [index, steps]
  );

  useEffect(() => () => {
    if (flipTimer.current) clearTimeout(flipTimer.current);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('button, a, input, textarea')) {
        if (e.key === ' ') return;
      }
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        go(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const step = steps[index];
  const isLast = index === steps.length - 1;

  const fileName = `primja-wrapped-${year}-${student.studentId}.png`;

  const handleSave = async () => {
    setBusy('save');
    try {
      const blob = await renderShareImage(stats, student.nickname);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast.success('บันทึกรูปแล้ว');
    } catch (e) {
      console.error(e);
      toast.error('สร้างรูปไม่สำเร็จ ลองใหม่อีกครั้งนะ');
    } finally {
      setBusy(null);
    }
  };

  const handleShare = async () => {
    setBusy('share');
    const text = `Wrapped ${year} ของฉัน: ทำการบ้านเสร็จ ${stats.done}/${stats.total} งาน (${stats.rate}%) — ${stats.persona.title}`;
    const url = `${window.location.origin}/wrapped`;
    try {
      const blob = await renderShareImage(stats, student.nickname);
      const file = new File([blob], fileName, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Primja Wrapped ${year}`, text });
      } else if (navigator.share) {
        await navigator.share({ title: `Primja Wrapped ${year}`, text, url });
      } else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        toast.success('คัดลอกข้อความแล้ว เอาไปวางแชร์ได้เลย');
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') {
        console.error(e);
        toast.error('แชร์ไม่สำเร็จ ลองกด “บันทึกรูป” แล้วแชร์รูปเองนะ');
      }
    } finally {
      setBusy(null);
    }
  };

  const ease = [0.22, 1, 0.36, 1] as const;
  const motionFor = (kind: Step['kind']) => {
    if (kind === 'cover')
      return {
        initial: { opacity: 0, scale: 0.94, y: 20 },
        animate: { opacity: 1, scale: 1, y: 0, rotateY: 0, transition: { duration: 0.6, ease } },
        // The cover swings open on its spine
        exit: { rotateY: -110, opacity: 0, x: '12%', transition: { duration: 0.55, ease: [0.55, 0, 0.75, 0.2] as const } },
        style: { transformOrigin: 'left center' },
      };
    if (kind === 'final')
      return {
        initial: { opacity: 0, y: 40, rotate: 2 },
        animate: { opacity: 1, y: 0, rotate: 0, transition: { duration: 0.55, ease } },
        exit: { opacity: 0, y: 30, transition: { duration: 0.25 } },
      };
    return {
      initial: { opacity: 0, scale: 0.92, rotateX: 8 },
      animate: { opacity: 1, scale: 1, rotateX: 0, transition: { duration: 0.6, ease } },
      exit: { opacity: 0, scale: 0.94, y: 20, transition: { duration: 0.25 } },
    };
  };

  const stepLabel =
    step.kind === 'cover'
      ? 'ปก'
      : step.kind === 'final'
        ? 'หน้าสุดท้าย'
        : step.pages.map((p) => PAGE_LABELS[p]).join(' และ ');

  return (
    <main
      className={styles.mat}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
      }}
    >
      <MatDecor />

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-30 flex items-center justify-between p-3 md:p-5">
        <Link href="/kanban" aria-label="ปิด Wrapped กลับไปที่บอร์ดงาน" className={`${styles.navBtn} inline-flex`}>
          <X size={20} aria-hidden="true" />
        </Link>
        <p className="rounded-full bg-black/25 px-4 py-1.5 text-white backdrop-blur-sm" style={{ ...fontMono, fontSize: 12, letterSpacing: '0.2em' }}>
          PRIMJA WRAPPED {year}
        </p>
        <button
          type="button"
          onClick={() => {
            setDir(1);
            setIndex(steps.length - 1);
          }}
          className="flex h-12 items-center gap-2 rounded-full bg-black/75 px-4 text-white backdrop-blur-md transition-colors hover:bg-black/90"
          style={fontKanit}
          aria-label="ไปหน้าบันทึกรูปและแชร์"
        >
          <Share2 size={18} aria-hidden="true" />
          <span className="hidden sm:inline">แชร์</span>
        </button>
      </div>

      {/* Stage */}
      <div
        className="absolute inset-0 z-10 flex items-center justify-center pb-16 pt-14 md:pb-10"
        style={{ perspective: 2200 }}
        onClick={(e) => {
          // Phones: tap the left third to go back, the rest to go forward (like stories)
          if (isWide || step.kind !== 'pages') return;
          if (e.target instanceof HTMLElement && e.target.closest('button, a')) return;
          const box = e.currentTarget.getBoundingClientRect();
          go(e.clientX - box.left < box.width * 0.33 ? -1 : 1);
        }}
      >
        <p className="sr-only" aria-live="polite">
          {`หน้า ${index + 1} จาก ${steps.length}: ${stepLabel}`}
        </p>
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={step.kind === 'pages' ? `${isWide ? 'w' : 'n'}-pages` : step.kind}
            custom={dir}
            {...motionFor(step.kind)}
            className="relative"
            style={{ transformStyle: 'preserve-3d', ...motionFor(step.kind).style }}
          >
            {step.kind === 'cover' && (
              <div className="flex flex-col items-center gap-5">
                <motion.p
                  initial={{ opacity: 0, y: -12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15, duration: 0.5 }}
                  className="text-center text-white drop-shadow"
                  style={{ ...fontKanit, fontWeight: 800, fontSize: 'clamp(20px, 3.2vw, 32px)' }}
                >
                  Wrapped ปี {year} ของคุณพร้อมแล้ว
                </motion.p>
                <button
                  type="button"
                  onClick={() => go(1)}
                  aria-label="เปิดสมุดพาสปอร์ต"
                  className={`${styles.coverBtn} relative block cursor-pointer`}
                  style={{ width: isWide ? `calc(${SPREAD_W} / 2 * 0.86)` : `calc(${SINGLE_W} * 0.92)`, aspectRatio: String(PAGE_RATIO) }}
                >
                  <Postcard label="ส่งงานจาก ม.2/3" />
                  <div className={`${styles.pageBox} relative z-10 h-full w-full`}>
                    <FrontCover year={year} nickname={student.nickname} total={stats.total} />
                  </div>
                </button>
                <p className="flex items-center gap-2 text-white/90" style={{ ...fontKanit, fontSize: 15 }}>
                  <span className={styles.pulseDot} aria-hidden="true" />
                  แตะสมุดเพื่อเปิด
                </p>
              </div>
            )}

            {step.kind === 'pages' && (
              <Book
                step={step}
                flip={flip}
                steps={steps}
                stats={stats}
                student={student}
              />
            )}

            {step.kind === 'final' && (
              <div className="flex items-center justify-center gap-[3vw]">
                {isWide && (
                  <div className={`${styles.pageBox} relative`} style={{ width: `calc(${SPREAD_W} / 2 * 0.8)`, aspectRatio: String(PAGE_RATIO), transform: 'rotate(-3deg)' }}>
                    <BackCover />
                  </div>
                )}
                <div className={`${styles.pageBox} relative`} style={{ width: isWide ? `calc(${SPREAD_W} / 2 * 0.86)` : SINGLE_W, aspectRatio: String(PAGE_RATIO) }}>
                  <ShareCard stats={stats} nickname={student.nickname} onSave={handleSave} onShare={handleShare} busy={busy} />
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Side arrows (wide screens) */}
      <button
        type="button"
        onClick={() => go(-1)}
        disabled={index === 0}
        aria-label="หน้าก่อนหน้า"
        className={`${styles.navBtn} absolute left-4 top-1/2 z-30 hidden -translate-y-1/2 md:inline-flex`}
      >
        <ChevronLeft size={22} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => go(1)}
        disabled={isLast}
        aria-label="หน้าถัดไป"
        className={`${styles.navBtn} absolute right-4 top-1/2 z-30 hidden -translate-y-1/2 md:inline-flex`}
      >
        <ChevronRight size={22} aria-hidden="true" />
      </button>

      {/* Bottom bar: progress + arrows on phones */}
      <div className="absolute inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 p-3 md:justify-center md:p-5">
        <button type="button" onClick={() => go(-1)} disabled={index === 0} aria-label="หน้าก่อนหน้า" className={`${styles.navBtn} inline-flex md:hidden`}>
          <ChevronLeft size={22} aria-hidden="true" />
        </button>
        <div className="flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-2 backdrop-blur-sm" aria-hidden="true">
          {steps.map((_, i) => (
            <span
              key={i}
              className="h-1.5 rounded-full transition-all duration-300"
              style={{ width: i === index ? 18 : 6, background: i === index ? '#fff' : 'rgba(255,255,255,0.45)' }}
            />
          ))}
        </div>
        <button type="button" onClick={() => go(1)} disabled={isLast} aria-label="หน้าถัดไป" className={`${styles.navBtn} inline-flex md:hidden`}>
          <ChevronRight size={22} aria-hidden="true" />
        </button>
      </div>

      <p className="absolute bottom-4 left-5 z-20 hidden text-white/55 md:block" style={{ ...fontMono, fontSize: 11, letterSpacing: '0.2em', fontWeight: 700 }}>
        PRIMJA · M.2/3
      </p>
    </main>
  );
}
