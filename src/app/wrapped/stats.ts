// Pure stat helpers for /wrapped. Safe to import from client and server.

export type WrappedTask = {
  id: string;
  subject: string;
  due_date: string;
  created_at?: string | null;
};

export type CompletionInfo = {
  status: 'todo' | 'in_progress' | 'done' | string;
  completed_at?: string | null;
  updated_at?: string | null;
};

export type MonthStat = { month: number; due: number; done: number };

export type SubjectStat = { subject: string; total: number; done: number; pending: number };

export type Persona = { title: string; line: string };

export type WrappedStats = {
  year: number;
  total: number;
  done: number;
  inProgress: number;
  notDone: number;
  overdue: number;
  rate: number; // 0..100
  months: MonthStat[];
  busiestMonth: number | null; // month with most homework due
  bestMonth: number | null; // month with most homework done
  firstMonth: number | null; // first month that had homework
  subjects: SubjectStat[]; // sorted by total desc
  pendingSubjects: SubjectStat[]; // sorted by pending desc, pending > 0
  activeDays: number; // distinct days the student finished something
  topWeekday: number | null; // 0 = Sunday
  // wall[month][day-1] = { due, done }
  wall: { due: number; done: number }[][];
  persona: Persona;
};

export const TH_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const TH_MONTHS_FULL = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];
export const TH_WEEKDAYS = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function argMax(values: number[]): number | null {
  let best = -1;
  let idx: number | null = null;
  values.forEach((v, i) => {
    if (v > 0 && v > best) {
      best = v;
      idx = i;
    }
  });
  return idx;
}

export function getPersona(total: number, rate: number): Persona {
  if (total === 0) return { title: 'ผู้ไร้การบ้าน', line: 'ปีนี้ยังไม่มีงานเข้ามาเลย สบายไป' };
  if (rate >= 90) return { title: 'ตัวตึงส่งงาน', line: 'งานมาเมื่อไหร่ ปิดจบเมื่อนั้น' };
  if (rate >= 70) return { title: 'สายส่งครบ จบในเวลา', line: 'ไม่ได้เร็วที่สุด แต่ไม่เคยทิ้งงาน' };
  if (rate >= 40) return { title: 'สายเผางานคืนสุดท้าย', line: 'ความกดดันคือเชื้อเพลิงชั้นดี' };
  return { title: 'ตำนานงานค้าง', line: 'ปีหน้าเอาใหม่ เริ่มจากงานที่ค้างก่อน' };
}

export function computeWrappedStats(
  tasks: WrappedTask[],
  completions: Record<string, CompletionInfo>,
  year: number,
  now: Date = new Date()
): WrappedStats {
  const yearTasks = tasks.filter((t) => {
    const d = new Date(t.due_date);
    return !Number.isNaN(d.getTime()) && d.getFullYear() === year;
  });

  const months: MonthStat[] = Array.from({ length: 12 }, (_, m) => ({ month: m, due: 0, done: 0 }));
  const wall = Array.from({ length: 12 }, (_, m) =>
    Array.from({ length: daysInMonth(year, m) }, () => ({ due: 0, done: 0 }))
  );
  const subjectMap = new Map<string, SubjectStat>();
  const activeDaySet = new Set<string>();
  const weekdayCounts = Array(7).fill(0) as number[];

  let done = 0;
  let inProgress = 0;
  let overdue = 0;

  for (const t of yearTasks) {
    const due = new Date(t.due_date);
    const c = completions[t.id];
    const isDone = c?.status === 'done';
    const subject = (t.subject || 'อื่นๆ').trim() || 'อื่นๆ';

    months[due.getMonth()].due += 1;
    wall[due.getMonth()][due.getDate() - 1].due += 1;

    const s = subjectMap.get(subject) || { subject, total: 0, done: 0, pending: 0 };
    s.total += 1;

    if (isDone) {
      done += 1;
      s.done += 1;
      // Credit the day it was finished; fall back to the due date if we don't know.
      const raw = c?.completed_at || c?.updated_at;
      const finished = raw ? new Date(raw) : due;
      const when = !Number.isNaN(finished.getTime()) && finished.getFullYear() === year ? finished : due;
      months[when.getMonth()].done += 1;
      wall[when.getMonth()][when.getDate() - 1].done += 1;
      activeDaySet.add(`${when.getMonth()}-${when.getDate()}`);
      weekdayCounts[when.getDay()] += 1;
    } else {
      s.pending += 1;
      if (c?.status === 'in_progress') inProgress += 1;
      if (due.getTime() < now.getTime()) overdue += 1;
    }
    subjectMap.set(subject, s);
  }

  const total = yearTasks.length;
  const rate = total ? Math.round((done / total) * 100) : 0;
  const subjects = [...subjectMap.values()].sort((a, b) => b.total - a.total || b.done - a.done);

  return {
    year,
    total,
    done,
    inProgress,
    notDone: total - done,
    overdue,
    rate,
    months,
    busiestMonth: argMax(months.map((m) => m.due)),
    bestMonth: argMax(months.map((m) => m.done)),
    firstMonth: months.findIndex((m) => m.due > 0) >= 0 ? months.findIndex((m) => m.due > 0) : null,
    subjects,
    pendingSubjects: subjects.filter((s) => s.pending > 0).sort((a, b) => b.pending - a.pending),
    activeDays: activeDaySet.size,
    topWeekday: argMax(weekdayCounts),
    wall,
    persona: getPersona(total, rate),
  };
}

// 5×7 dot-matrix digits for the big numbers (screen and share image).
export const DOT_DIGITS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};

/** Returns a boolean grid (rows × cols) for a number rendered in DOT_DIGITS with 1-col gaps. */
export function numberToDotGrid(value: number): boolean[][] {
  const digits = String(Math.max(0, Math.min(value, 9999))).split('');
  const rows: boolean[][] = Array.from({ length: 7 }, () => []);
  digits.forEach((d, i) => {
    const glyph = DOT_DIGITS[d] || DOT_DIGITS['0'];
    for (let r = 0; r < 7; r++) {
      if (i > 0) rows[r].push(false);
      for (const ch of glyph[r]) rows[r].push(ch === '1');
    }
  });
  return rows;
}
