'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import {
  verifyStudentCredentials,
  setStudentSessionCookies,
  getCurrentStudentSession,
  updateStudentPassword,
  skipStudentFirstLogin,
  getStudentAccountById,
} from '@/utils/studentAuth'
import { isRateLimited, recordFailure, clearFailures } from '@/utils/authz'

export async function login(formData: FormData) {
  const username = ((formData.get('username') || formData.get('email') || '') as string).trim()
  const password = ((formData.get('password') || '') as string).trim()
  const redirectParam = ((formData.get('redirect') || '') as string).trim()

  const redirectErrorSuffix = redirectParam ? `&redirect=${encodeURIComponent(redirectParam)}` : ''

  if (!username || !password) {
    redirect(`/login?message=${encodeURIComponent('กรุณากรอกเลขประจำตัวและรหัสผ่าน')}${redirectErrorSuffix}`)
  }

  // Brute-force protection: max 10 wrong passwords per student ID per 15 minutes
  const limitKey = `login:${username}`
  if (isRateLimited(limitKey, 10)) {
    redirect(
      `/login?message=${encodeURIComponent('ใส่รหัสผ่านผิดหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่')}${redirectErrorSuffix}`
    )
  }

  const studentAccount = await verifyStudentCredentials(username, password)
  if (!studentAccount) {
    recordFailure(limitKey, 15 * 60 * 1000)
  }
  if (studentAccount) {
    clearFailures(limitKey)
    await setStudentSessionCookies(studentAccount)
    revalidatePath('/', 'layout')

    // Redirect to first-time setup if security_question is NOT set yet
    // '__skipped__' = user has already gone through first-time page (even if they skipped)
    const hasCompletedSetup = !!studentAccount.security_question;
    if (!hasCompletedSetup) {
      redirect('/login/first-time')
    } else {
      // Only same-site paths. Browsers treat "/\evil.com" like "//evil.com", so block backslashes too.
      const isValidRedirect =
        redirectParam &&
        redirectParam.startsWith('/') &&
        !redirectParam.startsWith('//') &&
        !redirectParam.includes('\\') &&
        !/[\u0000-\u001f]/.test(redirectParam);
      redirect(isValidRedirect ? redirectParam : '/kanban')
    }
  }

  // 2. If student lookup failed, but username looks like a student ID, show helpful error
  const existingAccount = await getStudentAccountById(username)
  if (existingAccount) {
    redirect(
      `/login?message=${encodeURIComponent(
        'รหัสผ่านไม่ถูกต้อง (รหัสเริ่มต้นของนักเรียนคือ bBb@ตามด้วยเลขประจำตัว เช่น bBb@' + username + ')'
      )}${redirectErrorSuffix}`
    )
  }

  // 3. Reject email login completely
  if (username.includes('@')) {
    redirect(
      `/login?message=${encodeURIComponent(
        'ระบบยกเลิกการเข้าสู่ระบบด้วยอีเมลแล้ว กรุณาเข้าสู่ระบบด้วยเลขประจำตัวนักเรียน 5 หลัก (เช่น 30000)'
      )}${redirectErrorSuffix}`
    )
  }

  // 4. Default invalid message
  redirect(
    `/login?message=${encodeURIComponent('ไม่พบเลขประจำตัวนักเรียนนี้ กรุณาตรวจสอบเลขประจำตัว 5 หลักของคุณ')}${redirectErrorSuffix}`
  )
}

export async function saveFirstTimePassword(formData: FormData) {
  const session = await getCurrentStudentSession()
  if (!session) {
    redirect('/login')
  }

  const newPassword = ((formData.get('newPassword') || '') as string).trim()
  const confirmPassword = ((formData.get('confirmPassword') || '') as string).trim()
  const securityQuestion = ((formData.get('securityQuestion') || '') as string).trim()
  const securityAnswer = ((formData.get('securityAnswer') || '') as string).trim()

  if (!newPassword || newPassword.length < 4) {
    redirect('/login/first-time?error=' + encodeURIComponent('รหัสผ่านต้องมีความยาวอย่างน้อย 4 ตัวอักษร'))
  }

  if (newPassword !== confirmPassword) {
    redirect('/login/first-time?error=' + encodeURIComponent('รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน'))
  }

  if (!securityQuestion || !securityAnswer) {
    redirect('/login/first-time?error=' + encodeURIComponent('กรุณาเลือกคำถามความปลอดภัยและระบุคำตอบเพื่อใช้กู้คืนรหัสผ่าน'))
  }

  const { updateStudentSecuritySetup } = await import('@/utils/studentAuth')
  const result = await updateStudentSecuritySetup(
    session.student_id,
    newPassword,
    securityQuestion,
    securityAnswer
  )
  if (!result.success) {
    redirect('/login/first-time?error=' + encodeURIComponent(result.error || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล'))
  }

  // Refresh session with is_first_login = false
  const updatedAccount = await getStudentAccountById(session.student_id)
  if (updatedAccount) {
    await setStudentSessionCookies(updatedAccount)
  }

  revalidatePath('/', 'layout')
  redirect('/kanban')
}

export async function skipFirstTimePassword() {
  const session = await getCurrentStudentSession()
  if (!session) {
    redirect('/login')
  }

  await skipStudentFirstLogin(session.student_id)

  // Refresh session
  const updatedAccount = await getStudentAccountById(session.student_id)
  if (updatedAccount) {
    await setStudentSessionCookies(updatedAccount)
  }

  revalidatePath('/', 'layout')
  redirect('/kanban')
}

export async function signup() {
  redirect(
    '/login?message=' +
      encodeURIComponent('ระบบใช้งานบัญชีนักเรียนประจำห้อง ม.2/3 สามารถเข้าสู่ระบบด้วยเลขประจำตัวนักเรียนได้ทันที')
  )
}

export async function resetForgottenPasswordAction(studentId: string) {
  const cleanId = (studentId || '').trim()

  if (!cleanId) {
    return { success: false, error: 'กรุณากรอกเลขประจำตัวนักเรียน' }
  }

  const account = await getStudentAccountById(cleanId)
  if (!account) {
    return { success: false, error: `ไม่พบเลขประจำตัวนักเรียน ${cleanId} ในระบบห้อง ม.2/3` }
  }

  const { resetStudentPassword } = await import('@/utils/studentAuth')
  const res = await resetStudentPassword(cleanId)
  if (!res.success) {
    return { success: false, error: res.error || 'เกิดข้อผิดพลาดในการรีเซ็ตรหัสผ่าน' }
  }

  revalidatePath('/login')
  return {
    success: true,
    studentName: `${account.full_name} (${account.nickname})`,
    defaultPassword: res.defaultPassword || `bBb@${cleanId}`,
  }
}

export async function getStudentSecurityQuestionAction(studentId: string) {
  const { getStudentSecurityQuestion } = await import('@/utils/studentAuth')
  return await getStudentSecurityQuestion(studentId)
}

export async function verifyAndResetWithSecurityAnswerAction(
  studentId: string,
  answer: string,
  newPassword?: string
) {
  // Security answers (e.g. a favourite colour) are easy to guess: allow only 5 tries per hour
  const limitKey = `security-answer:${(studentId || '').trim()}`
  if (isRateLimited(limitKey, 5)) {
    return { success: false, error: 'ตอบผิดหลายครั้งเกินไป กรุณารอ 1 ชั่วโมง หรือติดต่อ Admin เพื่อรีเซ็ตรหัสผ่าน' }
  }
  const { verifyAndResetWithSecurityAnswer } = await import('@/utils/studentAuth')
  const res = await verifyAndResetWithSecurityAnswer(studentId, answer, newPassword)
  if (res.success) {
    clearFailures(limitKey)
  } else {
    recordFailure(limitKey, 60 * 60 * 1000)
  }
  revalidatePath('/login')
  return res
}
