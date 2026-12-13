'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight, Download, Share2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import styles from './wrapped.module.css';
import { computeWrappedStats, type CompletionInfo, type WrappedTask } from './stats';
import { BLUE, CREAM, DotNumber, INK, PAGE_LABELS, PAGE_ORDER, RED, type WrappedStudent } from './Pages';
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

// Single passport page: width / height
const PAGE_RATIO = 0.7;
const SPREAD_W = `min(94vw, 1120px, calc((100dvh - 190px) * ${PAGE_RATIO * 2}))`;
const SINGLE_W = `min(90vw, 460px, calc((100dvh - 210px) * ${PAGE_RATIO}))`;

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
      <div aria-hidden="true" className={styles.leaves}>
        <span style={{ left: '2%', top: '8%', width: '22%', height: '34%', transform: 'rotate(25deg)' }} />
        <span style={{ left: '14%', top: '52%', width: '18%', height: '30%', transform: 'rotate(-30deg)' }} />
        <span style={{ left: '62%', top: '-4%', width: '30%', height: '26%', transform: 'rotate(12deg)' }} />
        <span style={{ left: '80%', top: '30%', width: '20%', height: '40%', transform: 'rotate(-18deg)' }} />
        <span style={{ left: '40%', top: '70%', width: '28%', height: '24%', transform: 'rotate(40deg)' }} />
        <span style={{ left: '46%', top: '30%', width: '12%', height: '22%', transform: 'rotate(-50deg)', opacity: 0.6 }} />
      </div>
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

// ─────────────────────────────── Final share card ───────────────────────────────
function ShareCard({
  stats,
  onSave,
  onShare,
  busy,
}: {
  stats: ReturnType<typeof computeWrappedStats>;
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
        className="my-[5cqw] flex flex-1 items-center justify-center rounded-[1cqw]"
        style={{
          backgroundImage: 'radial-gradient(rgba(35,31,26,0.35) 0.35cqw, transparent 0.4cqw)',
          backgroundSize: '3cqw 3cqw',
        }}
      >
        <div className="flex flex-col items-center gap-[3cqw]">
          <DotNumber value={stats.done} dot={stats.done >= 100 ? 3.2 : 4.2} color={INK} gap={0.28} />
          <p style={{ ...fontSerif, fontSize: '3.6cqw', fontWeight: 600 }}>
            ปีนี้ทำเสร็จไป {stats.done} จาก {stats.total} งาน
          </p>
        </div>
      </div>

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

  const go = useCallback(
    (delta: number) => {
      setDir(delta);
      setIndex((i) => Math.max(0, Math.min(steps.length - 1, Math.min(i, steps.length - 1) + delta)));
    },
    [steps.length]
  );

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

  const variants = {
    enter: (d: number) => ({ opacity: 0, x: d * 70, rotateY: d * -10, scale: 0.98 }),
    center: { opacity: 1, x: 0, rotateY: 0, scale: 1, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as const } },
    exit: (d: number) => ({ opacity: 0, x: d * -50, rotateY: d * 8, scale: 0.98, transition: { duration: 0.25, ease: 'easeIn' as const } }),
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
      <div className="absolute inset-0 z-10 flex items-center justify-center pb-16 pt-14 md:pb-10" style={{ perspective: 1600 }}>
        <p className="sr-only" aria-live="polite">
          {`หน้า ${index + 1} จาก ${steps.length}: ${stepLabel}`}
        </p>
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={`${isWide ? 'w' : 'n'}-${index}`}
            custom={dir}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            className="relative"
          >
            {step.kind === 'cover' && (
              <div className="flex flex-col items-center gap-5">
                <p className="text-center text-white drop-shadow" style={{ ...fontKanit, fontWeight: 800, fontSize: 'clamp(20px, 3.2vw, 32px)' }}>
                  Wrapped ปี {year} ของคุณพร้อมแล้ว
                </p>
                <button
                  type="button"
                  onClick={() => go(1)}
                  aria-label="เปิดสมุดพาสปอร์ต"
                  className="relative block cursor-pointer transition-transform duration-300 hover:-translate-y-1 hover:rotate-[-1deg]"
                  style={{ width: isWide ? `calc(${SPREAD_W} / 2 * 0.86)` : `calc(${SINGLE_W} * 0.9)`, aspectRatio: String(PAGE_RATIO) }}
                >
                  <Postcard label="ส่งงานจาก ม.2/3" />
                  <div className={`${styles.pageBox} relative z-10 h-full w-full`}>
                    <FrontCover year={year} nickname={student.nickname} total={stats.total} />
                  </div>
                </button>
                <p className="text-white/85" style={{ ...fontKanit, fontSize: 15 }}>
                  แตะสมุดเพื่อเปิด
                </p>
              </div>
            )}

            {step.kind === 'pages' && (
              <div className="relative" style={{ width: step.pages.length === 2 ? SPREAD_W : SINGLE_W }}>
                <Postcard label="ส่งงานจาก ม.2/3" />
                <div
                  className="relative z-10 flex overflow-visible rounded-[1.4%] p-[0.9%] shadow-[0_40px_70px_-25px_rgba(0,25,0,0.65)]"
                  style={{ background: '#33449a', aspectRatio: String(PAGE_RATIO * step.pages.length) }}
                >
                  {step.pages.map((p, i) => {
                    const PageComp = PAGE_ORDER[p];
                    const radius =
                      step.pages.length === 1 ? '1.2%' : i === 0 ? '2% 0 0 2% / 1.4% 0 0 1.4%' : '0 2% 2% 0 / 0 1.4% 1.4% 0';
                    return (
                      <div key={p} className={`${styles.pageBox} relative h-full flex-1 overflow-hidden`} style={{ borderRadius: radius }}>
                        <PageComp stats={stats} student={student} />
                      </div>
                    );
                  })}
                  {step.pages.length === 2 && <div className={styles.fold} />}
                </div>
                {step.pages.includes(0) && (
                  <div className="absolute inset-0 z-20 pointer-events-none" style={{ containerType: 'inline-size' }}>
                    <NameSticker nickname={student.nickname} />
                  </div>
                )}
              </div>
            )}

            {step.kind === 'final' && (
              <div className="flex items-center justify-center gap-[3vw]">
                {isWide && (
                  <div className={`${styles.pageBox} relative`} style={{ width: `calc(${SPREAD_W} / 2 * 0.8)`, aspectRatio: String(PAGE_RATIO) }}>
                    <BackCover />
                  </div>
                )}
                <div className={`${styles.pageBox} relative`} style={{ width: isWide ? `calc(${SPREAD_W} / 2 * 0.86)` : SINGLE_W, aspectRatio: String(PAGE_RATIO) }}>
                  <ShareCard stats={stats} onSave={handleSave} onShare={handleShare} busy={busy} />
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
