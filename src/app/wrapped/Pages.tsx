'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import styles from './wrapped.module.css';
import {
  numberToDotGrid,
  TH_MONTHS_FULL,
  TH_MONTHS_SHORT,
  TH_WEEKDAYS,
  type WrappedStats,
} from './stats';

export type WrappedStudent = {
  studentId: string;
  studentNo: number;
  nickname: string;
  firstName: string;
  lastName: string;
};

export type PageProps = { stats: WrappedStats; student: WrappedStudent };

export const INK = '#231f1a';
export const BLUE = '#3f51e0';
export const RED = '#f2707a';
export const CREAM = '#f3efe4';

const MONTHS_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** Font size relative to the page width (pages are CSS containers). */
const cq = (n: number): CSSProperties => ({ fontSize: `${n}cqw` });

const fontAnton: CSSProperties = { fontFamily: 'var(--font-wr-anton), var(--font-wr-kanit), sans-serif' };
const fontKanit: CSSProperties = { fontFamily: 'var(--font-wr-kanit), sans-serif' };
const fontSerif: CSSProperties = { fontFamily: 'var(--font-wr-serif), serif' };
const fontMono: CSSProperties = { fontFamily: 'var(--font-wr-mono), ui-monospace, monospace' };

function Tag({ no, children, dark = false }: { no: string; children: ReactNode; dark?: boolean }) {
  return (
    <div className="flex items-center gap-[2cqw]" style={{ ...fontMono, ...cq(2.6) }}>
      <span
        className="rounded-full px-[2cqw] py-[0.6cqw] font-bold"
        style={{ background: dark ? CREAM : INK, color: dark ? INK : CREAM }}
      >
        # {no}
      </span>
      <span style={{ ...fontKanit, opacity: 0.8, fontWeight: 600 }}>
        {children}
      </span>
    </div>
  );
}

/** Vertical dotted wordmark along the outer edge of right-hand pages. */
function EdgeMark({ text, color = 'rgba(35,31,26,0.35)' }: { text: string; color?: string }) {
  return (
    <div
      aria-hidden="true"
      className="absolute right-[3cqw] top-[6cqw] tracking-[0.5em]"
      style={{ ...fontMono, ...cq(2.8), writingMode: 'vertical-rl', color, fontWeight: 700 }}
    >
      {text}
    </div>
  );
}

/** Counts up from 0 when the page appears (instant with reduced motion). */
export function CountUp({ value, suffix = '', duration = 1100, delay = 250 }: { value: number; suffix?: string; duration?: number; delay?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || value === 0) {
      const t = setTimeout(() => setN(value), 0);
      return () => clearTimeout(t);
    }
    let raf = 0;
    let start = 0;
    const tick = (t: number) => {
      if (!start) start = t;
      const k = Math.min(1, Math.max(0, (t - start - delay) / duration));
      setN(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, delay]);
  return (
    <>
      <span aria-hidden="true">{n}{suffix}</span>
      <span className="sr-only">{value}{suffix}</span>
    </>
  );
}

export function DotNumber({
  value,
  dot,
  color,
  gap = 0.35,
}: {
  value: number;
  dot: number; // dot diameter in cqw
  color: string;
  gap?: number; // gap as fraction of dot
}) {
  const grid = numberToDotGrid(value);
  return (
    <div aria-hidden="true" className="inline-grid" style={{ gap: `${dot * gap}cqw` }}>
      {grid.map((row, r) => (
        <div key={r} className="flex" style={{ gap: `${dot * gap}cqw` }}>
          {row.map((on, c) => (
            <span
              key={c}
              className="rounded-full"
              style={{
                width: `${dot}cqw`,
                height: `${dot}cqw`,
                background: on ? color : 'transparent',
                boxShadow: on ? 'none' : `inset 0 0 0 ${dot * 0.12}cqw ${color}22`,
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────── Page 1: holder ID ───────────────────────────────
export function IdPage({ stats, student }: PageProps) {
  const initials = (student.nickname || student.firstName || '?').slice(0, 2);
  const peak = stats.busiestMonth !== null ? MONTHS_EN[stats.busiestMonth] : 'NONE';
  const mrz1 = `P<M23<<${student.studentId}<<WRAPPED<${stats.year}`.padEnd(44, '<');
  const mrz2 = `M23${stats.year}<<${stats.done}D<<${stats.total}T<<PEAK<${peak}`.padEnd(44, '<');

  return (
    <div className={`${styles.page} ${styles.paper} h-full w-full p-[7cqw] flex flex-col`}>
      <Tag no="01">ข้อมูลผู้ถือ</Tag>

      <div className="mt-[5cqw] flex gap-[5cqw]">
        {/* Portrait */}
        <div className="relative shrink-0" style={{ width: '42cqw', aspectRatio: '0.82' }}>
          <div className="absolute inset-0 translate-x-[1.6cqw] translate-y-[1.6cqw]" style={{ background: RED }} />
          <div
            className="absolute inset-0 overflow-hidden"
            style={{
              background: '#e9e6f5',
              backgroundImage: `radial-gradient(${BLUE}55 0.5cqw, transparent 0.55cqw)`,
              backgroundSize: '3.2cqw 3.2cqw',
            }}
          >
            <svg viewBox="0 0 100 122" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <circle cx="50" cy="44" r="24" fill={BLUE} />
              <circle cx="50" cy="44" r="27" fill="none" stroke={BLUE} strokeWidth="1.2" strokeDasharray="2 2.4" />
              <path d="M8 122 C 12 88, 88 88, 92 122 Z" fill={BLUE} />
              <text
                x="50"
                y="51"
                textAnchor="middle"
                fill={CREAM}
                fontSize="19"
                fontWeight="900"
                style={{ fontFamily: 'var(--font-wr-kanit), sans-serif' }}
              >
                {initials}
              </text>
              <path d="M6 6 h8 M6 6 v8 M94 6 h-8 M94 6 v8" stroke={BLUE} strokeWidth="2" fill="none" />
            </svg>
          </div>
        </div>

        {/* Stats */}
        <dl className="flex-1 min-w-0 flex flex-col gap-[3cqw] pt-[1cqw]">
          {[
            { label: 'งานทั้งหมด', value: <CountUp value={stats.total} />, color: INK },
            { label: 'ทำเสร็จ', value: <CountUp value={stats.done} delay={400} />, color: BLUE },
            { label: 'อัตราส่งงาน', value: <CountUp value={stats.rate} suffix="%" delay={550} />, color: INK },
          ].map((s) => (
            <div key={s.label} className="border-b pb-[2cqw]" style={{ borderColor: 'rgba(35,31,26,0.12)' }}>
              <dt style={{ ...fontKanit, ...cq(3), opacity: 0.65 }}>
                {s.label}
              </dt>
              <dd className="leading-none mt-[1cqw]" style={{ ...fontAnton, ...cq(9), color: s.color }}>
                {s.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <h2
        className="mt-auto leading-[0.95] break-words"
        style={{ ...fontKanit, ...cq(student.nickname.length > 6 ? 15 : 21), fontWeight: 900, color: BLUE, textShadow: `0.9cqw 0.9cqw 0 ${RED}` }}
      >
        {student.nickname}
      </h2>
      <p className="mt-[1.5cqw]" style={{ ...fontSerif, ...cq(3.4), opacity: 0.75 }}>
        {student.firstName} {student.lastName} · เลขที่ {student.studentNo}
      </p>

      <div
        className="mt-[4cqw] rounded-[1cqw] px-[3cqw] py-[2.4cqw] leading-[1.9] overflow-hidden whitespace-nowrap"
        style={{ ...fontMono, ...cq(2.55), background: 'rgba(35,31,26,0.05)', letterSpacing: '0.12em', opacity: 0.8 }}
        aria-hidden="true"
      >
        <div>{mrz1}</div>
        <div>{mrz2}</div>
      </div>
    </div>
  );
}

// ─────────────────────────────── Page 2: monthly stamps ───────────────────────────────
const STAMP_TILT = [-8, 5, -3, 7, -6, 3, -9, 6, -4, 8, -2, 5];

export function StampsPage({ stats }: PageProps) {
  const { busiestMonth, firstMonth } = stats;
  const summary =
    stats.total === 0
      ? 'ปีนี้ยังไม่มีการบ้านเข้ามาเลย เล่มนี้เลยยังว่างอยู่'
      : `เริ่มมีงานตั้งแต่เดือน${TH_MONTHS_FULL[firstMonth ?? 0]} ทำเสร็จไป ${stats.done} งาน${
          busiestMonth !== null ? ` และเดือน${TH_MONTHS_FULL[busiestMonth]}คือเดือนที่งานเข้าหนักที่สุด` : ''
        }`;

  return (
    <div className={`${styles.page} ${styles.paper} h-full w-full p-[7cqw] pr-[10cqw] flex flex-col`}>
      <EdgeMark text="PRIMJA·M2/3" />
      <h2 className="leading-[1.05]" style={{ ...fontKanit, ...cq(8.4), fontWeight: 900 }}>
        ปีของคุณ
        <br />
        ประทับตราแล้ว
      </h2>
      <p className="mt-[3cqw] leading-relaxed" style={{ ...fontSerif, ...cq(3.5) }}>
        {summary}
      </p>

      <ol className="mt-auto grid grid-cols-4 gap-x-[3cqw] gap-y-[3.5cqw]" aria-label="จำนวนงานที่ทำเสร็จในแต่ละเดือน">
        {stats.months.map((m) => {
          const isPeak = busiestMonth === m.month;
          const empty = m.due === 0;
          return (
            <li
              key={m.month}
              className="relative mx-auto flex aspect-square w-full items-center justify-center rounded-full"
              style={{ transform: `rotate(${STAMP_TILT[m.month]}deg)`, maxWidth: '17cqw' }}
              aria-label={`${TH_MONTHS_FULL[m.month]} ${empty ? 'ไม่มีงาน' : `ทำเสร็จ ${m.done} จาก ${m.due} งาน`}`}
            >
              <div
                className={`${empty ? '' : styles.stampInk} absolute inset-0 rounded-full flex flex-col items-center justify-center`}
                style={{
                  border: empty ? '0.35cqw dashed rgba(35,31,26,0.2)' : `0.5cqw solid ${BLUE}`,
                  boxShadow: empty ? 'none' : `inset 0 0 0 1.1cqw ${isPeak ? BLUE : 'transparent'}, inset 0 0 0 1.5cqw ${isPeak ? CREAM : BLUE}33`,
                  background: isPeak ? BLUE : 'transparent',
                  color: isPeak ? CREAM : empty ? 'rgba(35,31,26,0.3)' : BLUE,
                  outline: isPeak ? `0.6cqw solid ${RED}` : 'none',
                  outlineOffset: '1cqw',
                }}
              >
                <span className="leading-none" style={{ ...fontKanit, ...cq(3.6), fontWeight: 800 }}>
                  {TH_MONTHS_SHORT[m.month]}
                </span>
                <span className="mt-[0.6cqw] leading-none" style={{ ...fontKanit, ...cq(2.1), fontWeight: 600 }}>
                  {empty ? 'ว่าง' : `${m.done}/${m.due}`}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ─────────────────────────────── Page 3: done (big number) ───────────────────────────────
export function DonePage({ stats }: PageProps) {
  return (
    <div className={`${styles.page} ${styles.paperPink} h-full w-full p-[7cqw] flex flex-col`} style={{ color: INK }}>
      <Tag no="02">ที่ทำเสร็จ</Tag>
      <div className="flex-1 flex items-center">
        <p className="leading-[0.82]" style={{ ...fontAnton, ...cq(stats.done >= 100 ? 46 : 62) }}>
          <CountUp value={stats.done} duration={1400} />
        </p>
      </div>
      <p className="leading-tight" style={{ ...fontSerif, ...cq(7.4), fontWeight: 600 }}>
        งานที่ทำเสร็จ.
      </p>
      <p className="mt-[2cqw]" style={{ ...fontKanit, ...cq(3.4), opacity: 0.75 }}>
        จากทั้งหมด {stats.total} งาน · ส่งไป {stats.rate}%
      </p>
    </div>
  );
}

// ─────────────────────────────── Page 4: subjects as polaroids ───────────────────────────────
const CARD_COLORS = ['#6b74e8', '#7fd1b0', '#b9a6f0', '#e8cf6a', '#f5a3a8'];
const CARD_LAYOUT = [
  { left: '6%', top: '17%', rot: -5, wide: true },
  { left: '60%', top: '14%', rot: 4 },
  { left: '34%', top: '40%', rot: -2 },
  { left: '7%', top: '71%', rot: 3 },
  { left: '60%', top: '66%', rot: -4 },
];

/** Short label for a Thai subject, cut on grapheme boundaries (never splits vowels/tone marks). */
function subjectAbbr(subject: string): string {
  const core = subject.replace(/^ภาษา/, '').replace(/(ศาสตร์|ศึกษา)$/, '').trim() || subject;
  const graphemes =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(core)].map((g) => g.segment)
      : Array.from(core);
  return graphemes.slice(0, 5).join('');
}

export function SubjectsPage({ stats }: PageProps) {
  const top = stats.subjects.slice(0, 5);
  return (
    <div className={`${styles.page} ${styles.paperPink} h-full w-full p-[7cqw]`} style={{ color: INK }}>
      <EdgeMark text="SUBJECTS" color="rgba(35,31,26,0.3)" />
      <h3 className="relative z-10" style={{ ...fontKanit, ...cq(4.4), fontWeight: 800 }}>
        วิชาที่งานเยอะที่สุด
      </h3>
      {top[0] && (
        <p className="relative z-10" style={{ ...fontSerif, ...cq(3.2), fontWeight: 600 }}>
          {top[0].subject} มาแรงสุด {top[0].total} งาน
        </p>
      )}
      {top.length === 0 && (
        <p className="mt-[20cqw] text-center" style={{ ...fontSerif, ...cq(4) }}>
          ยังไม่มีวิชาไหนสั่งงานเลย
        </p>
      )}
      <ul>
        {top.map((s, i) => {
          const pos = CARD_LAYOUT[i];
          return (
            <li
              key={s.subject}
              className="absolute bg-white p-[1.8cqw] pb-[1.2cqw] shadow-[0_1.5cqw_3cqw_-1cqw_rgba(0,0,0,0.35)]"
              style={{
                left: pos.left,
                top: pos.top,
                width: pos.wide ? '46cqw' : '32cqw',
                transform: `rotate(${pos.rot}deg)`,
              }}
            >
              <div
                className="flex items-center justify-center rounded-[0.8cqw]"
                style={{ background: CARD_COLORS[i], aspectRatio: pos.wide ? '1.6' : '1' }}
              >
                <span
                  className="whitespace-nowrap px-[1cqw]"
                  style={{ ...fontKanit, ...cq((pos.wide ? 11 : 8) * Math.min(1, 3.2 / Math.max(subjectAbbr(s.subject).length, 1)) + 1.5), fontWeight: 900, color: INK }}
                >
                  {subjectAbbr(s.subject)}
                </span>
              </div>
              <p className="mt-[1.2cqw] truncate" style={{ ...fontSerif, ...cq(3) }} title={s.subject}>
                {s.subject}
              </p>
              <p style={{ ...fontMono, ...cq(2.4), opacity: 0.7 }}>
                {s.done}/{s.total} เสร็จ
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ─────────────────────────────── Page 5: not done ───────────────────────────────
export function NotDonePage({ stats }: PageProps) {
  const clean = stats.notDone === 0 && stats.total > 0;
  return (
    <div className={`${styles.page} ${styles.paperInk} h-full w-full p-[7cqw] flex flex-col`}>
      <Tag no="03" dark>
        ยังไม่ได้ทำ
      </Tag>
      <p className="mt-[6cqw] leading-[0.82]" style={{ ...fontAnton, ...cq(stats.notDone >= 100 ? 40 : 52), color: RED }}>
        <CountUp value={stats.notDone} duration={1300} />
      </p>
      <p className="mt-[3cqw] leading-tight" style={{ ...fontSerif, ...cq(6.4), fontWeight: 600 }}>
        {clean ? 'ไม่มีงานค้างเลย.' : 'งานที่ยังไม่ได้ทำ.'}
      </p>

      <dl className="mt-[5cqw] grid grid-cols-2 gap-[3cqw]">
        <div className="rounded-[2cqw] p-[3cqw]" style={{ background: 'rgba(243,239,228,0.08)' }}>
          <dt style={{ ...fontKanit, ...cq(2.9), opacity: 0.7 }}>เลยกำหนดแล้ว</dt>
          <dd style={{ ...fontAnton, ...cq(9), color: RED }}><CountUp value={stats.overdue} delay={700} /></dd>
        </div>
        <div className="rounded-[2cqw] p-[3cqw]" style={{ background: 'rgba(243,239,228,0.08)' }}>
          <dt style={{ ...fontKanit, ...cq(2.9), opacity: 0.7 }}>กำลังทำอยู่</dt>
          <dd style={{ ...fontAnton, ...cq(9) }}><CountUp value={stats.inProgress} delay={800} /></dd>
        </div>
      </dl>

      {stats.pendingSubjects.length > 0 ? (
        <div className="mt-auto">
          <p style={{ ...fontKanit, ...cq(3), opacity: 0.7 }}>ค้างเยอะสุดในวิชา</p>
          <ul className="mt-[1.5cqw] flex flex-wrap gap-[1.5cqw]">
            {stats.pendingSubjects.slice(0, 3).map((s) => (
              <li
                key={s.subject}
                className="rounded-full px-[2.6cqw] py-[1cqw] whitespace-nowrap"
                style={{ ...fontKanit, ...cq(3.1), border: '0.3cqw solid rgba(243,239,228,0.35)' }}
              >
                {s.subject} · {s.pending}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-auto" style={{ ...fontSerif, ...cq(3.6), opacity: 0.85 }}>
          {clean ? 'ตัวจริงของห้อง ไม่ทิ้งงานสักชิ้น' : 'ปีนี้ยังไม่มีงานเข้ามา'}
        </p>
      )}
    </div>
  );
}

// ─────────────────────────────── Page 6: the wall ───────────────────────────────
function wallColor(done: number, due: number): CSSProperties {
  if (done >= 3) return { background: INK };
  if (done === 2) return { background: 'rgba(35,31,26,0.7)' };
  if (done === 1) return { background: 'rgba(35,31,26,0.45)' };
  if (due > 0) return { boxShadow: `inset 0 0 0 0.22cqw ${RED}`, background: `${RED}22` };
  return { background: 'rgba(35,31,26,0.07)' };
}

export function WallPage({ stats }: PageProps) {
  return (
    <div className={`${styles.page} ${styles.paper} h-full w-full p-[7cqw] flex flex-col`}>
      <div className="flex items-baseline justify-between">
        <h3 style={{ ...fontKanit, ...cq(7), fontWeight: 900 }}>กำแพงของคุณ</h3>
        <span style={{ ...fontMono, ...cq(3), opacity: 0.7 }}>{stats.year}</span>
      </div>
      <p style={{ ...fontSerif, ...cq(3.3), opacity: 0.8 }}>หนึ่งช่องคือหนึ่งวันของปี ช่องเข้มคือวันที่คุณปิดงานได้</p>

      <div className="mt-[4cqw] flex-1 flex flex-col justify-between" role="img" aria-label={`ปิดงานได้ใน ${stats.activeDays} วันของปี`}>
        {stats.wall.map((days, m) => (
          <div key={m} className="flex items-center gap-[2cqw]">
            <span className="w-[8cqw] shrink-0" style={{ ...fontMono, ...cq(2.3), opacity: 0.65 }}>
              {MONTHS_EN[m]}
            </span>
            <div className="flex-1 grid gap-[0.45cqw]" style={{ gridTemplateColumns: 'repeat(31, minmax(0, 1fr))' }}>
              {days.map((d, i) => (
                <span key={i} className="block aspect-[0.55] rounded-[0.3cqw]" style={wallColor(d.done, d.due)} />
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-[4cqw] flex items-center justify-between" style={{ ...fontMono, ...cq(2.4) }}>
        <span className="flex items-center gap-[1cqw]">
          น้อย
          {[1, 2, 3].map((n) => (
            <span key={n} className="inline-block w-[2cqw] h-[3cqw] rounded-[0.3cqw]" style={wallColor(n, 0)} />
          ))}
          มาก
          <span className="ml-[2cqw] inline-block w-[2cqw] h-[3cqw] rounded-[0.3cqw]" style={wallColor(0, 1)} />
          มีงานส่ง
        </span>
        <span style={{ fontWeight: 700 }}>{stats.activeDays} วันที่ลุยงาน</span>
      </div>
    </div>
  );
}

// ─────────────────────────────── Page 7: persona stamp ───────────────────────────────
export function PersonaPage({ stats }: PageProps) {
  return (
    <div className={`${styles.page} ${styles.paper} h-full w-full p-[7cqw] flex flex-col`}>
      <Tag no="04">คุณคือ</Tag>
      <div className="flex-1 flex items-center justify-center">
        <div
          className={`${styles.stampInk} relative flex aspect-square w-[72cqw] items-center justify-center rounded-full text-center`}
          style={{ border: `1.6cqw solid ${RED}`, color: RED, transform: 'rotate(-9deg)' }}
        >
          <div className="absolute inset-[3cqw] rounded-full" style={{ border: `0.5cqw dashed ${RED}` }} />
          <div className="px-[9cqw]">
            <p style={{ ...fontMono, ...cq(3), letterSpacing: '0.3em', fontWeight: 700 }}>CLASS OF M.2/3</p>
            <p className="my-[2cqw] leading-[1.05]" style={{ ...fontKanit, ...cq(9), fontWeight: 900 }}>
              {stats.persona.title}
            </p>
            <p style={{ ...fontMono, ...cq(3), letterSpacing: '0.3em', fontWeight: 700 }}>
              {stats.rate}% · {stats.year}
            </p>
          </div>
        </div>
      </div>
      <p className="text-center leading-snug" style={{ ...fontSerif, ...cq(4.4), fontWeight: 600 }}>
        “{stats.persona.line}”
      </p>
    </div>
  );
}

// ─────────────────────────────── Page 8: highlights ───────────────────────────────
export function HighlightsPage({ stats }: PageProps) {
  const rows = [
    { k: 'วิชาที่งานเยอะสุด', v: stats.subjects[0]?.subject ?? '—', sub: stats.subjects[0] ? `${stats.subjects[0].total} งาน` : '' },
    {
      k: 'เดือนที่ปิดงานได้มากสุด',
      v: stats.bestMonth !== null ? TH_MONTHS_FULL[stats.bestMonth] : '—',
      sub: stats.bestMonth !== null ? `${stats.months[stats.bestMonth].done} งาน` : '',
    },
    { k: 'วันที่ชอบปิดงาน', v: stats.topWeekday !== null ? TH_WEEKDAYS[stats.topWeekday] : '—', sub: '' },
    { k: 'วันที่ลุยงานทั้งปี', v: `${stats.activeDays} วัน`, sub: '' },
  ];
  return (
    <div className={`${styles.page} ${styles.paper} h-full w-full p-[7cqw] pr-[10cqw] flex flex-col`}>
      <EdgeMark text="HIGHLIGHTS" />
      <h3 className="leading-[1.05]" style={{ ...fontKanit, ...cq(8), fontWeight: 900 }}>
        ไฮไลต์
        <br />
        ของปีนี้
      </h3>
      <dl className="mt-auto flex flex-col">
        {rows.map((r, i) => (
          <div
            key={r.k}
            className="flex items-end justify-between gap-[3cqw] py-[3cqw]"
            style={{ borderTop: i === 0 ? 'none' : '0.25cqw solid rgba(35,31,26,0.12)' }}
          >
            <dt style={{ ...fontKanit, ...cq(3.2), opacity: 0.65 }}>{r.k}</dt>
            <dd className="text-right min-w-0">
              <span className="block truncate leading-tight" style={{ ...fontKanit, ...cq(5.6), fontWeight: 800, color: BLUE }}>
                {r.v}
              </span>
              {r.sub && <span style={{ ...fontMono, ...cq(2.6), opacity: 0.7 }}>{r.sub}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export const PAGE_ORDER = [IdPage, StampsPage, DonePage, SubjectsPage, NotDonePage, WallPage, PersonaPage, HighlightsPage];
export const PAGE_LABELS = [
  'ข้อมูลผู้ถือ',
  'ตราประทับรายเดือน',
  'งานที่ทำเสร็จ',
  'วิชาที่งานเยอะที่สุด',
  'งานที่ยังไม่ได้ทำ',
  'กำแพงรายวัน',
  'คุณคือใคร',
  'ไฮไลต์ของปี',
];
