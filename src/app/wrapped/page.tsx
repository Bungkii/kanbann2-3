import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { getCurrentStudentSession } from '@/utils/studentAuth';
import { getStudentTaskCompletionRecords } from '@/utils/studentTaskCompletions';
import WrappedClient from './WrappedClient';
import type { CompletionInfo, WrappedTask } from './stats';
import { wrappedFontVars } from './fonts';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Wrapped ปีนี้ของคุณ | พริมจ๋า ม.2/3',
  description: 'สรุปการบ้านทั้งปีของคุณ ทำไปกี่งาน ค้างกี่งาน แบบพาสปอร์ต',
  robots: { index: false },
};

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder';
  return createAdminClient(url, key, { auth: { persistSession: false } });
}

/** Development-only sample data: /wrapped?demo=1 (never available in production). */
function buildDemoData(year: number) {
  const subjects = ['คณิตศาสตร์', 'วิทยาศาสตร์', 'ภาษาไทย', 'ภาษาอังกฤษ', 'สังคมศึกษา', 'ศิลปะ', 'คอมพิวเตอร์'];
  const tasks: WrappedTask[] = [];
  const completions: Record<string, CompletionInfo> = {};
  let seed = 7;
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 64; i++) {
    const month = [4, 5, 5, 6, 6, 6, 7, 7, 8, 9, 10, 10, 11][Math.floor(rand() * 13)];
    const due = new Date(year, month, 1 + Math.floor(rand() * 27), 16);
    const id = `demo-${i}`;
    tasks.push({ id, subject: subjects[Math.floor(rand() * rand() * subjects.length)], due_date: due.toISOString() });
    const r = rand();
    if (r < 0.72) {
      const done = new Date(due.getTime() - Math.floor(rand() * 4) * 86400000);
      completions[id] = { status: 'done', completed_at: done.toISOString() };
    } else if (r < 0.82) {
      completions[id] = { status: 'in_progress' };
    }
  }
  return { tasks, completions };
}

export default async function WrappedPage(props: { searchParams: Promise<{ demo?: string }> }) {
  const searchParams = await props.searchParams;
  // The class lives in Thailand: decide the year in Bangkok time, not the server's UTC
  const year = Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Bangkok', year: 'numeric' }).format(new Date()));

  if (process.env.NODE_ENV !== 'production' && searchParams.demo) {
    const demo = buildDemoData(year);
    return (
      <div className={wrappedFontVars}>
        <WrappedClient
          year={year}
          tasks={demo.tasks}
          serverCompletions={demo.completions}
          student={{ studentId: '30260', studentNo: 37, nickname: 'บุ้งกี๋', firstName: 'ตัวอย่าง', lastName: 'ทดสอบ' }}
        />
      </div>
    );
  }

  const session = await getCurrentStudentSession();
  if (!session) {
    redirect('/login?redirect=/wrapped');
  }

  const [{ data: tasks }, records] = await Promise.all([
    getAdminClient()
      .from('homework_tasks')
      .select('id, subject, due_date, created_at')
      .order('due_date', { ascending: true }),
    getStudentTaskCompletionRecords(session.student_id),
  ]);

  const completions: Record<string, CompletionInfo> = {};
  for (const r of records) {
    completions[r.task_id] = { status: r.status, completed_at: r.completed_at, updated_at: r.updated_at };
  }

  return (
    <div className={wrappedFontVars}>
      <WrappedClient
        year={year}
        tasks={(tasks || []) as WrappedTask[]}
        serverCompletions={completions}
        student={{
          studentId: session.student_id,
          studentNo: session.student_no,
          nickname: session.nickname || session.first_name,
          firstName: session.first_name,
          lastName: session.last_name,
        }}
      />
    </div>
  );
}
