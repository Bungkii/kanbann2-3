'use server'

import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import { getSessionWithRole, isRankedRole, FORBIDDEN_MESSAGE, UNAUTHORIZED_MESSAGE } from '@/utils/authz'

const TASK_STATUSES = ['todo', 'in_progress', 'done'] as const

// Use service role key to bypass RLS — student auth uses custom JWT, not Supabase auth
function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  return createSupabaseClient(url, key)
}

export async function updateTaskStatus(taskId: string, newStatus: string) {
  if (!(await getSessionWithRole())) return { error: FORBIDDEN_MESSAGE }
  if (!(TASK_STATUSES as readonly string[]).includes(newStatus)) return { error: 'Invalid status' }
  const supabase = getAdminClient()

  const { error } = await supabase
    .from('homework_tasks')
    .update({ status: newStatus })
    .eq('id', taskId)

  if (error) {
    console.error('Error updating task status:', error)
    return { error: error.message }
  }

  revalidatePath('/kanban')
  return { success: true }
}

export async function deleteTask(taskId: string) {
  if (!(await getSessionWithRole())) return { error: FORBIDDEN_MESSAGE }
  const supabase = getAdminClient()

  const { error } = await supabase
    .from('homework_tasks')
    .delete()
    .eq('id', taskId)

  if (error) {
    console.error('Error deleting task:', error)
    return { error: error.message }
  }

  revalidatePath('/kanban')
  return { success: true }
}

export async function updateTaskDetails(
  taskId: string, 
  data: {
    subject: string;
    due_date: string;
    details: string;
    teacher_name: string | null;
    submission_method: string | null;
    image_url?: string | null;
    image_urls?: string[] | null;
  }
) {
  if (!(await getSessionWithRole())) return { error: FORBIDDEN_MESSAGE }
  const supabase = getAdminClient()

  // Whitelist columns so callers cannot overwrite arbitrary fields (e.g. created_by)
  const updateData: Record<string, any> = {
    subject: data.subject,
    due_date: data.due_date,
    details: data.details,
    teacher_name: data.teacher_name,
    submission_method: data.submission_method,
  }
  if (data.image_url !== undefined) updateData.image_url = data.image_url
  if (data.image_urls !== undefined) updateData.image_urls = data.image_urls
  let { error } = await supabase
    .from('homework_tasks')
    .update(updateData)
    .eq('id', taskId)

  if (error && error.message.includes("'image_urls'")) {
    console.warn('[updateTaskDetails] image_urls missing in schema cache, retrying without it')
    delete updateData.image_urls
    const retry = await supabase.from('homework_tasks').update(updateData).eq('id', taskId)
    error = retry.error
  }

  if (error) {
    console.error('Error updating task details:', error)
    return { error: error.message }
  }

  revalidatePath('/kanban')
  return { success: true }
}

/**
 * Updates a student's personal task completion status (todo | in_progress | done)
 * and syncs it to the parent portal.
 */
export async function updateStudentTaskStatusAction(
  taskId: string,
  newStatus: 'todo' | 'in_progress' | 'done',
  studentIdOverride?: string
) {
  const { getCurrentStudentSession } = await import('@/utils/studentAuth');
  const { setStudentTaskCompletion } = await import('@/utils/studentTaskCompletions');

  const session = await getCurrentStudentSession();
  if (!session) {
    return { success: false, error: UNAUTHORIZED_MESSAGE };
  }
  if (!(TASK_STATUSES as readonly string[]).includes(newStatus)) {
    return { success: false, error: 'Invalid status' };
  }

  // Students may only change their own status; ranked users may act for others.
  let studentId = session.student_id;
  if (studentIdOverride && studentIdOverride !== session.student_id) {
    if (!isRankedRole(session.role)) {
      return { success: false, error: FORBIDDEN_MESSAGE };
    }
    studentId = studentIdOverride;
  }

  const result = await setStudentTaskCompletion(studentId, taskId, newStatus);
  revalidatePath('/kanban');
  revalidatePath('/parent/assignments');
  return { ...result, studentId };
}

/**
 * Reads all personal task completion statuses for a student.
 */
export async function getStudentTaskCompletionsAction(studentId: string) {
  const { getStudentTaskCompletions } = await import('@/utils/studentTaskCompletions');
  return await getStudentTaskCompletions(studentId);
}
