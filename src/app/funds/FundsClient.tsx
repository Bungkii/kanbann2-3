'use client'

import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Banknote, 
  ChevronLeft, 
  ChevronRight, 
  CheckCircle2, 
  Circle, 
  HandCoins, 
  Settings, 
  X, 
  Plus, 
  Minus, 
  Equal, 
  RotateCcw, 
  Receipt, 
  Trash2, 
  Camera, 
  Image as ImageIcon, 
  FileSpreadsheet, 
  FileText, 
  Calendar,
  AlertTriangle,
  CalendarDays,
  Check,
  Sparkles,
  ShieldAlert
} from 'lucide-react'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { 
  toggleFundStatus, 
  setFundsBalanceAdjustment, 
  addExpense, 
  deleteExpense, 
  getFundsForWeek, 
  setFundsSettings,
  resetFundsCycleAction
} from './actions'
import { useRouter, useSearchParams } from 'next/navigation'
import { STUDENTS } from '@/data/students'

type FundRecord = {
  student_number: number;
  is_paid: boolean;
  amount: number;
}

export type ExpenseRecord = {
  id: string;
  amount: number;
  description: string;
  receipt_url: string | null;
  created_at: string;
  created_by: string;
}

type FundsStats = {
  sumPaid: number;
  adjustment: number;
  sumExpenses: number;
  totalFunds: number;
}

type FundsSettings = {
  startDate: string | null;
  endDate: string | null;
  finalExamDate: string | null;
  recordedWeeks?: string[];
}

type FundsClientProps = {
  isLoggedIn: boolean;
  isParentMode?: boolean;
  fundsStats: FundsStats;
  currentWeekStart: string;
  selectedWeek?: string;
  fundsData: FundRecord[];
  expenses: ExpenseRecord[];
  settings: FundsSettings;
}

// Timezone-safe date helper
function parseDateParts(dateStr: string): Date {
  const parts = dateStr.split('-').map(Number)
  if (parts.length === 3) {
    return new Date(parts[0], parts[1] - 1, parts[2])
  }
  return new Date(dateStr)
}

function formatDateISO(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getMonday(d: string | Date): string {
  let dt: Date
  if (typeof d === 'string') {
    dt = parseDateParts(d)
  } else {
    dt = new Date(d)
  }
  const day = dt.getDay()
  const diff = dt.getDate() - day + (day === 0 ? -6 : 1)
  dt.setDate(diff)
  return formatDateISO(dt)
}

export default function FundsClient({ 
  isLoggedIn, 
  isParentMode = false, 
  fundsStats: initialFundsStats, 
  currentWeekStart, 
  selectedWeek,
  fundsData: initialFundsData, 
  expenses: initialExpenses, 
  settings: initialSettings 
}: FundsClientProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  
  const currentWeek = searchParams.get('week') || selectedWeek || currentWeekStart
  const [weekStart, setWeekStart] = useState<string>(currentWeek)
  const [loading, setLoading] = useState(false)

  // Local state for instant updates (Optimistic UI)
  const [localFundsData, setLocalFundsData] = useState(initialFundsData)
  const [localFundsStats, setLocalFundsStats] = useState(initialFundsStats)
  const [localExpenses, setLocalExpenses] = useState(initialExpenses)
  const [localSettings, setLocalSettings] = useState(initialSettings)

  // Sync with props if they change from server without state bounce
  useEffect(() => {
    if (!selectedWeek || selectedWeek === weekStart) {
      setLocalFundsData(initialFundsData)
    }
    setLocalFundsStats(initialFundsStats)
    setLocalExpenses(initialExpenses)
    setLocalSettings(initialSettings)
  }, [initialFundsData, initialFundsStats, initialExpenses, initialSettings, selectedWeek, weekStart])

  // Keep weekStart in sync if URL changes
  useEffect(() => {
    const urlWeek = searchParams.get('week')
    if (urlWeek && urlWeek !== weekStart) {
      setWeekStart(urlWeek)
    }
  }, [searchParams, weekStart])

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalTab, setModalTab] = useState<'adjust' | 'dates' | 'reset'>('adjust')
  const [adjType, setAdjType] = useState<'add' | 'sub' | 'set'>('set')
  const [adjAmount, setAdjAmount] = useState('')
  const [settingStartDate, setSettingStartDate] = useState(localSettings.startDate || '')
  const [settingEndDate, setSettingEndDate] = useState(localSettings.endDate || '')
  const [settingExamDate, setSettingExamDate] = useState(localSettings.finalExamDate || '')
  
  // Reset Cycle State
  const [resetConfirmText, setResetConfirmText] = useState('')
  const [isResettingCycle, setIsResettingCycle] = useState(false)
  const [resetStartDate, setResetStartDate] = useState(localSettings.startDate || getMonday(new Date()))
  const [resetEndDate, setResetEndDate] = useState(localSettings.endDate || '')
  const [resetExamDate, setResetExamDate] = useState(localSettings.finalExamDate || '')
  
  // Edit Student Amount State
  const [editingStudent, setEditingStudent] = useState<{ num: number, amount: number, isPaid: boolean } | null>(null)
  const [editStudentAmount, setEditStudentAmount] = useState('')
  
  // Expense Modal State
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false)
  const [expAmount, setExpAmount] = useState('')
  const [expDesc, setExpDesc] = useState('')
  const [expFile, setExpFile] = useState<File | null>(null)
  const [expPreview, setExpPreview] = useState<string | null>(null)
  const [lightboxImg, setLightboxImg] = useState<string | null>(null)

  // Highlight selected student for parents
  const [highlightedStudent, setHighlightedStudent] = useState<{ student_no: number; student_id?: string; prefix?: string; first_name?: string; last_name?: string; full_name: string; nickname: string } | null>(null)

  useEffect(() => {
    if (isParentMode) {
      try {
        const saved = localStorage.getItem('parent_selected_student')
        if (saved) {
          const parsed = JSON.parse(saved)
          if (parsed?.student_no) {
            setHighlightedStudent(parsed)
          }
        }
      } catch (e) {}
    }
  }, [isParentMode])

  const isCurrentWeek = weekStart === currentWeekStart
  const students = useMemo(() => {
    const maxNo = Math.max(52, ...STUDENTS.map(s => s.student_no), ...localFundsData.map(f => f.student_number || 0))
    return Array.from({ length: maxNo }, (_, i) => i + 1)
  }, [localFundsData])

  // Robust, timezone-safe generation of available weeks based on configured cycle
  const weeksList = useMemo(() => {
    const weekSet = new Set<string>()
    
    const defaultStart = () => {
      const now = new Date()
      return getMonday(new Date(now.getFullYear(), now.getMonth(), 1))
    }

    const startStr = localSettings.startDate ? getMonday(localSettings.startDate) : defaultStart()
    
    let endStr: string
    if (localSettings.endDate) {
      endStr = getMonday(localSettings.endDate)
    } else {
      const sDate = parseDateParts(startStr)
      const defaultEnd = new Date(sDate)
      defaultEnd.setDate(defaultEnd.getDate() + 7 * 11) // 12 weeks total
      endStr = getMonday(defaultEnd)
    }

    const startDate = parseDateParts(startStr)
    const endDate = parseDateParts(endStr)

    let cur = startDate <= endDate ? new Date(startDate) : new Date(endDate)
    const limitEnd = startDate <= endDate ? new Date(endDate) : new Date(startDate)

    let count = 0
    while (cur <= limitEnd && count < 60) {
      weekSet.add(formatDateISO(cur))
      cur.setDate(cur.getDate() + 7)
      count++
    }

    // Always include current week
    if (currentWeekStart) {
      weekSet.add(getMonday(currentWeekStart))
    }

    // Only include recorded weeks if they are within or after the cycle's start date
    if (localSettings.recordedWeeks && Array.isArray(localSettings.recordedWeeks)) {
      localSettings.recordedWeeks.forEach((w: string) => {
        if (w && (!localSettings.startDate || w >= startStr)) {
          weekSet.add(getMonday(w))
        }
      })
    }

    return Array.from(weekSet).sort().reverse() // Newest first
  }, [localSettings, currentWeekStart])

  const chronologicalWeeks = useMemo(() => {
    return Array.from(new Set(weeksList)).sort()
  }, [weeksList])

  const getWeekOptionLabel = (w: string) => {
    const idx = chronologicalWeeks.indexOf(w)
    const start = parseDateParts(w)
    const end = new Date(start)
    end.setDate(end.getDate() + 6)
    
    const startStr = `${start.getDate()} ${start.toLocaleDateString('th-TH', { month: 'short' })}`
    const endStr = `${end.getDate()} ${end.toLocaleDateString('th-TH', { month: 'short', year: '2-digit' })}`
    
    const isThisWeek = w === currentWeekStart ? ' ⭐ (สัปดาห์นี้)' : ''
    return `สัปดาห์ที่ ${idx + 1}: ${startStr} – ${endStr}${isThisWeek}`
  }

  const changeWeek = async (direction: 'prev' | 'next' | string) => {
    let targetDateStr = direction
    if (direction === 'prev' || direction === 'next') {
      const curIdx = weeksList.indexOf(weekStart)
      if (direction === 'next') {
        if (curIdx > 0) {
          targetDateStr = weeksList[curIdx - 1]
        } else {
          return
        }
      } else {
        if (curIdx >= 0 && curIdx < weeksList.length - 1) {
          targetDateStr = weeksList[curIdx + 1]
        } else {
          const curDate = parseDateParts(weekStart)
          curDate.setDate(curDate.getDate() - 7)
          targetDateStr = formatDateISO(curDate)
        }
      }
    }
    
    setLoading(true)
    setWeekStart(targetDateStr)
    const basePath = isParentMode ? '/parent/funds' : '/funds'
    router.push(`${basePath}?week=${targetDateStr}`)
    
    try {
      const data = await getFundsForWeek(targetDateStr)
      setLocalFundsData(data)
    } catch (e) {
      toast.error('ไม่สามารถดึงข้อมูลสัปดาห์นี้ได้')
    } finally {
      setLoading(false)
    }
  }

  const submitAdjustment = async () => {
    if (!adjAmount) return toast.error('กรุณาระบุจำนวนเงิน')
    const num = Number(adjAmount)
    if (isNaN(num)) return toast.error('กรุณาใส่ตัวเลขที่ถูกต้อง')
    
    let finalAdjustment = 0
    if (adjType === 'add') {
      finalAdjustment = localFundsStats.adjustment + num
    } else if (adjType === 'sub') {
      finalAdjustment = localFundsStats.adjustment - num
    } else if (adjType === 'set') {
      finalAdjustment = num - localFundsStats.sumPaid
    }

    const toastId = toast.loading('กำลังอัปเดตยอดเงิน...')
    const res = await setFundsBalanceAdjustment(finalAdjustment)
    if (res.success) {
      toast.success('อัปเดตยอดเงินสำเร็จ!', { id: toastId })
      setLocalFundsStats(prev => ({
        ...prev,
        adjustment: finalAdjustment,
        totalFunds: prev.sumPaid + finalAdjustment - prev.sumExpenses
      }))
      setIsModalOpen(false)
      setAdjAmount('')
      router.refresh()
    } else {
      toast.error(res.error || 'เกิดข้อผิดพลาด', { id: toastId })
    }
  }

  const resetAdjustment = async () => {
    if (!confirm('ยืนยันล้างยอดปรับฐานทั้งหมด (ยอดจะเหลือเท่ากับที่เก็บได้จริง)?')) return
    const toastId = toast.loading('กำลังล้างยอด...')
    const res = await setFundsBalanceAdjustment(0)
    if (res.success) {
      toast.success('ล้างยอดสำเร็จ!', { id: toastId })
      setLocalFundsStats(prev => ({
        ...prev,
        adjustment: 0,
        totalFunds: prev.sumPaid - prev.sumExpenses
      }))
      setIsModalOpen(false)
      router.refresh()
    } else {
      toast.error(res.error || 'เกิดข้อผิดพลาด', { id: toastId })
    }
  }

  const submitSettings = async () => {
    setLoading(true)
    const toastId = toast.loading('กำลังบันทึกการตั้งค่าวันที่...')
    const result = await setFundsSettings(settingStartDate, settingEndDate, settingExamDate)
    setLoading(false)
    if (result.error) {
      toast.error(result.error, { id: toastId })
    } else {
      toast.success('บันทึกรอบวันที่เก็บเงินเรียบร้อยแล้ว!', { id: toastId })
      setLocalSettings(prev => ({
        ...prev,
        startDate: settingStartDate,
        endDate: settingEndDate,
        finalExamDate: settingExamDate
      }))
      setIsModalOpen(false)
      window.location.reload()
    }
  }

  const handleResetCycle = async () => {
    if (resetConfirmText.trim() !== 'ยืนยัน') {
      return toast.error('กรุณาพิมพ์คำว่า "ยืนยัน" ในช่องเพื่อยืนยันการรีเซ็ต')
    }

    const confirmMsg = `ยืนยันรีเซ็ตรอบเก็บเงินใหม่?\n\n• ยอดเงินคงเหลือสุทธิ ${localFundsStats.totalFunds.toLocaleString()} บาท จะถูกยกไปเป็นเงินตั้งต้น\n• ประวัติรายจ่ายทั้งหมด ${localExpenses.length} รายการ จะถูกเก็บไว้ครบถ้วน\n• ประวัติการติ๊กเงินของนักเรียนจะถูกล้างเพื่อเริ่มรอบใหม่`
    if (!window.confirm(confirmMsg)) {
      return
    }

    setIsResettingCycle(true)
    const toastId = toast.loading('กำลังรีเซ็ตระบบและยกยอดเงินคงเหลือ...')

    try {
      const res = await resetFundsCycleAction({
        newStartDate: resetStartDate || null,
        newEndDate: resetEndDate || null,
        newExamDate: resetExamDate || null,
      })

      if (res.error) {
        toast.error(res.error, { id: toastId })
        setIsResettingCycle(false)
        return
      }

      toast.success(
        `รีเซ็ตระบบเริ่มใหม่สำเร็จ! ยอดคงเหลือ ${res.remainingBalance?.toLocaleString()} บาท ถูกยกมาเป็นเงินตั้งต้นเรียบร้อย`,
        { id: toastId, duration: 6000 }
      )
      
      setIsModalOpen(false)
      setResetConfirmText('')
      
      setTimeout(() => {
        window.location.href = isParentMode ? '/parent/funds' : '/funds'
      }, 600)
    } catch (err: any) {
      toast.error(err.message || 'เกิดข้อผิดพลาดในการรีเซ็ต', { id: toastId })
      setIsResettingCycle(false)
    }
  }

  const submitExpense = async () => {
    if (!expAmount || !expDesc) return toast.error('กรุณากรอกข้อมูลให้ครบถ้วน')
    const num = Number(expAmount)
    if (isNaN(num) || num <= 0) return toast.error('กรุณาใส่จำนวนเงินที่ถูกต้อง')

    const toastId = toast.loading('กำลังบันทึกรายจ่าย...')
    let receiptUrl = null

    try {
      if (expFile) {
        toast.loading('กำลังอัปโหลดใบเสร็จ (ImgBB)...', { id: toastId })
        const formData = new FormData()
        formData.append('image', expFile)
        
        const imgbbResponse = await fetch('https://api.imgbb.com/1/upload?key=1596fbd05841877b8aaed415ed93e575', {
          method: 'POST',
          body: formData
        })
        const result = await imgbbResponse.json()
        
        if (!result.success) {
          throw new Error(result.error?.message || 'ImgBB upload failed')
        }
        
        receiptUrl = result.data.url
      }

      toast.loading('กำลังบันทึกข้อมูล...', { id: toastId })
      const res = await addExpense(num, expDesc, receiptUrl)
      
      if (res.error) throw new Error(res.error)
      
      toast.success('บันทึกรายจ่ายสำเร็จ!', { id: toastId })
      
      setLocalFundsStats(prev => ({
        ...prev,
        sumExpenses: prev.sumExpenses + num,
        totalFunds: prev.totalFunds - num
      }))
      setIsExpenseModalOpen(false)
      setExpAmount('')
      setExpDesc('')
      setExpFile(null)
      setExpPreview(null)
      
      router.refresh()
    } catch (err: any) {
      toast.error(err.message || 'เกิดข้อผิดพลาด', { id: toastId })
    }
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setExpFile(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setExpPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleDeleteExpense = async (id: string) => {
    if (!confirm('ยืนยันลบรายการใช้จ่ายนี้?')) return
    const toastId = toast.loading('กำลังลบ...')
    const res = await deleteExpense(id)
    if (res.success) {
      toast.success('ลบสำเร็จ!', { id: toastId })
      const expToDelete = localExpenses.find(e => e.id === id)
      if (expToDelete) {
        setLocalFundsStats(prev => ({
          ...prev,
          sumExpenses: prev.sumExpenses - expToDelete.amount,
          totalFunds: prev.totalFunds + expToDelete.amount
        }))
        setLocalExpenses(prev => prev.filter(e => e.id !== id))
      }
      router.refresh()
    } else {
      toast.error(res.error || 'เกิดข้อผิดพลาด', { id: toastId })
    }
  }

  const handleToggle = async (studentNo: number, currentlyPaid: boolean) => {
    if (!isLoggedIn) {
      toast.error('เฉพาะผู้มียศ (Leader, Finance, Admin, SuperAdmin) ที่ล็อกอินแล้วเท่านั้นที่กดติ๊กจ่ายเงินได้')
      return
    }

    const newIsPaid = !currentlyPaid
    const oldRecord = localFundsData.find(f => f.student_number === studentNo)
    const oldAmount = oldRecord?.is_paid ? (oldRecord.amount || 20) : 0
    const newAmount = 20
    const difference = newIsPaid ? newAmount : -oldAmount

    // Optimistic UI Update
    setLocalFundsData(prev => {
      const exists = prev.find(p => p.student_number === studentNo)
      if (exists) {
        return prev.map(p => p.student_number === studentNo ? { ...p, is_paid: newIsPaid, amount: newIsPaid ? newAmount : exists.amount } : p)
      } else {
        return [...prev, { student_number: studentNo, is_paid: newIsPaid, amount: newAmount }]
      }
    })

    setLocalFundsStats(prev => ({
      ...prev,
      sumPaid: prev.sumPaid + difference,
      totalFunds: prev.totalFunds + difference
    }))

    // Server request in background
    try {
      const res = await toggleFundStatus(weekStart, studentNo, newIsPaid, newIsPaid ? newAmount : (oldRecord?.amount || 20))
      if (res.error) {
        toast.error(res.error)
        // Revert on error
        setLocalFundsData(prev => {
          return prev.map(p => p.student_number === studentNo ? { ...p, is_paid: currentlyPaid, amount: oldAmount } : p)
        })
        setLocalFundsStats(prev => ({
          ...prev,
          sumPaid: prev.sumPaid - difference,
          totalFunds: prev.totalFunds - difference
        }))
      } else {
        const studentInfo = STUDENTS.find(s => s.student_no === studentNo)
        const nameLabel = studentInfo ? `${studentInfo.nickname} (${studentNo})` : `เลขที่ ${studentNo}`
        toast.success(newIsPaid ? `✓ บันทึกจ่ายแล้ว: ${nameLabel}` : `ยกเลิกจ่าย: ${nameLabel}`, { duration: 1500 })
      }
    } catch (err) {
      toast.error('เกิดข้อผิดพลาด')
      // Revert on error
      setLocalFundsData(prev => {
        return prev.map(p => p.student_number === studentNo ? { ...p, is_paid: currentlyPaid, amount: oldAmount } : p)
      })
      setLocalFundsStats(prev => ({
        ...prev,
        sumPaid: prev.sumPaid - difference,
        totalFunds: prev.totalFunds - difference
      }))
    }
  }

  const submitEditStudent = async () => {
    if (!editingStudent) return
    const numAmt = Number(editStudentAmount)
    if (isNaN(numAmt) || numAmt < 0) return toast.error('กรุณาใส่ตัวเลขที่ถูกต้อง')
    
    const newIsPaid = numAmt > 0
    
    // Calculate difference for stats
    const oldRecord = localFundsData.find(f => f.student_number === editingStudent.num)
    const oldAmount = oldRecord?.is_paid ? (oldRecord.amount || 20) : 0
    const difference = (newIsPaid ? numAmt : 0) - oldAmount
    
    // Optimistic Update
    setLocalFundsData(prev => {
      const exists = prev.find(p => p.student_number === editingStudent.num)
      if (exists) {
        return prev.map(p => p.student_number === editingStudent.num ? { ...p, is_paid: newIsPaid, amount: numAmt } : p)
      } else {
        return [...prev, { student_number: editingStudent.num, is_paid: newIsPaid, amount: numAmt }]
      }
    })

    setLocalFundsStats(prev => ({
      ...prev,
      sumPaid: prev.sumPaid + difference,
      totalFunds: prev.totalFunds + difference
    }))

    const toastId = toast.loading('กำลังบันทึกยอดเงิน...')
    const targetStudentNum = editingStudent.num
    setEditingStudent(null)

    // Server request in background
    try {
      const res = await toggleFundStatus(weekStart, targetStudentNum, newIsPaid, numAmt)
      if (res.error) {
        toast.error(res.error, { id: toastId })
        router.refresh()
      } else {
        toast.success('บันทึกยอดสำเร็จ', { id: toastId })
      }
    } catch (err) {
      toast.error('เกิดข้อผิดพลาด', { id: toastId })
      router.refresh()
    }
  }

  const unpaidStudents = students.filter(num => !(localFundsData.find(f => f.student_number === num)?.is_paid))
  const paidStudents = students.filter(num => localFundsData.find(f => f.student_number === num)?.is_paid)

  const paidCount = paidStudents.length
  const unpaidCount = unpaidStudents.length
  const weekSumPaid = paidStudents.reduce((acc, num) => {
    const r = localFundsData.find(f => f.student_number === num)
    return acc + (r?.amount || 20)
  }, 0)

  // Original Card Appearance with nickname, first name, and 1-click toggle
  const renderStudentBtn = (num: number, isPaid: boolean) => {
    const fundRecord = localFundsData.find(f => f.student_number === num)
    const amount = fundRecord?.amount || 20
    const isMyChild = isParentMode && highlightedStudent?.student_no === num
    const studentInfo = STUDENTS.find(s => s.student_no === num)

    return (
      <motion.div
        key={num}
        layout
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.8 }}
        className={`relative ${isMyChild ? 'z-20' : ''}`}
      >
        <button
          onClick={() => handleToggle(num, isPaid)}
          disabled={!isLoggedIn}
          title={studentInfo ? `${studentInfo.full_name} (${studentInfo.nickname})` : `เลขที่ ${num}`}
          className={`w-full h-full relative flex flex-col items-center justify-between p-2.5 sm:p-3 rounded-2xl border-2 transition-all duration-200 text-center ${
            isMyChild ? 'ring-4 ring-indigo-500 ring-offset-2 scale-105 shadow-lg bg-indigo-50/50' : ''
          } ${
            isPaid 
              ? 'bg-emerald-50/70 border-emerald-300 hover:border-emerald-400 shadow-xs' 
              : 'bg-white border-slate-200 hover:border-rose-300 hover:bg-rose-50/30'
          } ${!isLoggedIn && 'cursor-default'}`}
        >
          {isMyChild && (
            <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-2.5 py-0.5 bg-indigo-600 text-white text-[10px] font-bold rounded-full shadow-md whitespace-nowrap z-10 animate-bounce">
              ⭐ บุตรหลานของคุณ
            </span>
          )}

          {/* Student Number & Status Top Row */}
          <div className="w-full flex items-center justify-between gap-1 mb-1">
            <span className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
              isPaid ? 'bg-emerald-200 text-emerald-800' : 'bg-slate-100 text-slate-600'
            }`}>
              {num}
            </span>
            {isPaid ? (
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100/80 px-1.5 py-0.5 rounded-md">
                {amount}฿ ✓
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-rose-500 bg-rose-50 px-1.5 py-0.5 rounded-md">
                ค้างจ่าย
              </span>
            )}
          </div>

          {/* Student Nickname & Name */}
          <div className="w-full my-1">
            <p className={`text-sm font-bold truncate leading-tight ${isPaid ? 'text-emerald-900' : 'text-slate-800'}`}>
              {studentInfo?.nickname || `เลขที่ ${num}`}
            </p>
            <p className="text-[10px] text-slate-400 truncate mt-0.5 max-w-full">
              {studentInfo?.first_name || ''}
            </p>
          </div>

          {/* Status Indicator Bar */}
          <div className="w-full pt-1 border-t border-slate-100/80 flex items-center justify-center">
            {isPaid ? (
              <div className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                <span>จ่ายแล้ว</span>
              </div>
            ) : (
              <div className="flex items-center gap-1 text-[10px] font-medium text-slate-400">
                <Circle size={10} className="text-slate-300 shrink-0" />
                <span>ยังไม่จ่าย</span>
              </div>
            )}
          </div>
        </button>

        {isLoggedIn && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              setEditingStudent({ num, amount, isPaid })
              setEditStudentAmount(amount.toString())
            }}
            className="absolute top-1.5 right-1.5 p-1 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded-lg transition-colors z-10"
            title="แก้ไขยอดเงิน"
          >
            <Settings size={12} />
          </button>
        )}
      </motion.div>
    )
  }

  return (
    <motion.main 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="max-w-5xl mx-auto p-4 sm:p-8 pt-20"
    >
      {/* Top Header Card */}
      <div className="bg-white rounded-3xl p-6 sm:p-10 shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 mb-8 relative overflow-hidden">
        {/* Background decorations */}
        <div className="absolute top-0 right-0 -mt-8 -mr-8 w-48 h-48 bg-emerald-50 opacity-50 rounded-full blur-3xl"></div>
        
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
              <HandCoins className="text-amber-500" size={32} />
              {isParentMode ? 'บัญชีเงินห้อง ม.2/3' : 'ระบบทวงเงินห้อง'}
            </h1>
            <p className="text-slate-500 mt-2">
              {isParentMode
                ? 'สัปดาห์ละ 20 บาท สำหรับกิจกรรมและของใช้ส่วนรวม (ตรวจสอบความโปร่งใส)'
                : 'สัปดาห์ละ 20 บาท สำหรับกิจกรรมและของใช้ส่วนรวม'}
            </p>
          </div>

          <div className="flex flex-col items-end gap-2 w-full sm:w-auto">
            <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-4 w-full sm:w-auto">
              <div className="p-3 bg-amber-100 text-amber-600 rounded-xl">
                <Banknote size={24} />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-500">ยอดเงินคงเหลือห้อง</p>
                <p className="text-2xl font-bold text-slate-800">{localFundsStats.totalFunds.toLocaleString()} ฿</p>
              </div>
            </div>
            {isLoggedIn && (
              <button 
                onClick={() => setIsModalOpen(true)} 
                className="mt-2 w-full bg-slate-800 hover:bg-slate-900 text-white font-medium py-2 px-4 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2"
                title="ตั้งค่าระบบและยอดเงิน"
              >
                <Settings size={16} />
                ตั้งค่าระบบ
              </button>
            )}
          </div>
        </div>

        {/* 4 Financial Breakdown Metrics (New System Feature) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-6 border-t border-slate-100">
          <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-100">
            <span className="text-xs text-slate-500 font-medium">📥 เก็บได้รอบนี้</span>
            <p className="text-base sm:text-lg font-bold text-emerald-700 mt-0.5">
              {weekSumPaid.toLocaleString()} ฿
            </p>
            <span className="text-[11px] text-slate-400">({paidCount} จาก {students.length} คน)</span>
          </div>

          <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-100">
            <span className="text-xs text-slate-500 font-medium">🏛️ ยอดยกมา / ปรับฐาน</span>
            <p className={`text-base sm:text-lg font-bold mt-0.5 ${localFundsStats.adjustment >= 0 ? 'text-slate-800' : 'text-rose-600'}`}>
              {localFundsStats.adjustment > 0 ? '+' : ''}{localFundsStats.adjustment.toLocaleString()} ฿
            </p>
            <span className="text-[11px] text-slate-400">เงินตั้งต้นยกมา</span>
          </div>

          <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-100">
            <span className="text-xs text-slate-500 font-medium">💰 เก็บสะสมทั้งหมด</span>
            <p className="text-base sm:text-lg font-bold text-indigo-700 mt-0.5">
              {localFundsStats.sumPaid.toLocaleString()} ฿
            </p>
            <span className="text-[11px] text-slate-400">รวมทุกสัปดาห์</span>
          </div>

          <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-100">
            <span className="text-xs text-slate-500 font-medium">💸 รายจ่ายรวม</span>
            <p className="text-base sm:text-lg font-bold text-rose-600 mt-0.5">
              -{localFundsStats.sumExpenses.toLocaleString()} ฿
            </p>
            <span className="text-[11px] text-slate-400">{localExpenses.length} รายการ</span>
          </div>
        </div>
      </div>

      {/* Week Navigation & Export Actions */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 mb-8">
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6">
          <button 
            onClick={() => changeWeek('prev')}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition-colors"
          >
            <ChevronLeft size={20} />
          </button>
          
          <div className="text-center flex-1 mx-4">
            <h2 className="text-lg sm:text-xl font-bold text-slate-800 flex flex-wrap items-center justify-center gap-2">
              <span>สัปดาห์:</span>
              <select
                value={weekStart}
                onChange={(e) => changeWeek(e.target.value)}
                className="bg-white px-3 py-1.5 rounded-xl border border-slate-200 font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm sm:text-base cursor-pointer shadow-2xs max-w-[280px] truncate"
              >
                {weeksList.map((w) => (
                  <option key={w} value={w}>
                    {getWeekOptionLabel(w)}
                  </option>
                ))}
              </select>
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {paidCount} คนจ่ายแล้ว • {unpaidCount} คนยังไม่จ่าย
            </p>
          </div>

          <button 
            onClick={() => changeWeek('next')}
            className={`p-2 rounded-xl border border-slate-200 transition-colors ${isCurrentWeek ? 'opacity-50 cursor-not-allowed' : 'hover:bg-slate-50 text-slate-600'}`}
            disabled={isCurrentWeek}
          >
            <ChevronRight size={20} />
          </button>
        </div>

        {/* Export Buttons */}
        <div className="flex items-center justify-end gap-2 mb-6">
          <a 
            href={`/api/export-funds-csv?week=${weekStart}`}
            download
            className="px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-semibold rounded-xl text-xs flex items-center gap-1.5 transition-colors"
            title="ดาวน์โหลดสรุปบัญชี CSV / Excel (ยอดยกมา + นักเรียน + รายจ่าย)"
          >
            <FileSpreadsheet size={15} />
            Export CSV
          </a>

          <a 
            href={`/api/export-funds?week=${weekStart}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-semibold rounded-xl text-xs flex items-center gap-1.5 transition-colors"
            title="เปิดและพิมพ์รายงาน PDF พร้อมตารางยอดยกมาและรายชื่อ"
          >
            <FileText size={15} />
            Export PDF
          </a>
        </div>

        {/* Progress bar */}
        <div className="w-full bg-slate-100 rounded-full h-3 mb-8 overflow-hidden flex">
          <motion.div 
            initial={{ width: 0 }}
            animate={{ width: `${(paidCount / students.length) * 100}%` }}
            className="bg-emerald-500 h-full"
          />
        </div>

        {isParentMode ? (
          <div className="mb-6 p-4 bg-emerald-50 text-emerald-800 rounded-xl flex items-start gap-3 border border-emerald-200/60">
            <div>
              <p className="font-semibold text-emerald-900">โหมดตรวจสอบข้อมูลสำหรับผู้ปกครอง</p>
              <p className="text-sm text-emerald-700">ผู้ปกครองสามารถตรวจสอบสถานะการชำระเงินค่าบำรุงห้องและใบเสร็จค่าใช้จ่ายทั้งหมดได้อย่างโปร่งใส</p>
            </div>
          </div>
        ) : !isLoggedIn && (
          <div className="mb-6 p-4 bg-blue-50 text-blue-700 rounded-xl flex items-start gap-3 border border-blue-100">
            <div>
              <p className="font-semibold">เฉพาะผู้มียศที่ล็อกอินแล้วจัดการเงินห้องได้</p>
              <p className="text-sm opacity-90">Leader, Finance, Admin หรือ SuperAdmin ล็อกอินแล้วกดติ๊กจ่ายเงินให้เพื่อนได้ทันทีเลยครับ</p>
            </div>
          </div>
        )}

        {/* Personalized Student Payment Status (For Parents) */}
        {isParentMode && highlightedStudent && (
          <div className="mb-6 p-4 sm:p-5 bg-white rounded-3xl border border-sky-100/90 shadow-[0_4px_20px_rgba(0,0,0,0.03)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
              <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-white border border-slate-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)] flex items-center justify-center shrink-0 p-2 overflow-hidden">
                <img
                  src={highlightedStudent.prefix === 'ด.ญ.' ? '/asset/student-girl.webp' : '/asset/student-boy.webp'}
                  alt={highlightedStudent.prefix || 'นักเรียน'}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <h4 className="text-base sm:text-lg md:text-xl font-extrabold text-slate-800 tracking-tight truncate">
                  {highlightedStudent.prefix === 'ด.ญ.' ? 'เด็กหญิง' : highlightedStudent.prefix === 'ด.ช.' ? 'เด็กชาย' : (highlightedStudent.prefix || '')}{highlightedStudent.first_name || highlightedStudent.full_name} {highlightedStudent.last_name || ''}
                </h4>
                <p className="text-xs sm:text-sm text-slate-400 font-medium mt-0.5 sm:mt-1 flex items-center gap-1.5 flex-wrap">
                  <span className="text-slate-600 font-semibold">ชื่อเล่น {highlightedStudent.nickname}</span>
                  <span className="text-slate-300">·</span>
                  <span>เลขที่ {highlightedStudent.student_no}</span>
                  <span className="text-slate-300">·</span>
                  <span>เลขประจำตัว {highlightedStudent.student_id}</span>
                </p>
              </div>
            </div>

            <div className="shrink-0 w-full sm:w-auto flex justify-end">
              <span className={`px-3.5 py-1.5 rounded-full text-xs font-bold shadow-2xs ${
                localFundsData.find(f => f.student_number === highlightedStudent.student_no)?.is_paid
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}>
                {localFundsData.find(f => f.student_number === highlightedStudent.student_no)?.is_paid
                  ? '✅ ชำระค่าห้องสัปดาห์นี้แล้ว'
                  : '⏳ ยังไม่ชำระค่าห้องสัปดาห์นี้ (20 บาท)'}
              </span>
            </div>
          </div>
        )}

        {/* Students Grids */}
        <div className="mb-8">
          <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
            <Circle className="text-rose-400" size={20} /> 
            ยังไม่จ่าย ({unpaidStudents.length} คน)
          </h3>
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-3">
            {unpaidStudents.map(num => renderStudentBtn(num, false))}
          </div>
        </div>

        <div>
          <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
            <CheckCircle2 className="text-emerald-500" size={20} /> 
            จ่ายแล้ว ({paidStudents.length} คน)
          </h3>
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-3">
            {paidStudents.map(num => renderStudentBtn(num, true))}
          </div>
        </div>
      </div>

      {/* Expense Tracking Section */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 mb-8">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <Receipt className="text-rose-500" size={24} />
              ประวัติการใช้จ่าย
            </h2>
            <p className="text-sm text-slate-500 mt-1">ยอดรวมทั้งหมด: {localFundsStats.sumExpenses.toLocaleString()} ฿</p>
          </div>
          {isLoggedIn && (
            <button 
              onClick={() => setIsExpenseModalOpen(true)}
              className="bg-rose-500 hover:bg-rose-600 text-white font-medium px-4 py-2 rounded-full shadow-sm transition-all flex items-center gap-2 text-sm"
            >
              <Plus size={16} />
              บันทึกรายจ่าย
            </button>
          )}
        </div>

        {localExpenses.length === 0 ? (
          <div className="text-center py-10 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            <Receipt size={40} className="mx-auto text-slate-300 mb-2" />
            <p className="text-slate-500">ยังไม่มีประวัติการใช้จ่าย</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {localExpenses.map(exp => (
              <div key={exp.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col hover:border-slate-300 transition-colors shadow-sm">
                <div className="flex justify-between items-start mb-2">
                  <span className="font-bold text-slate-800 line-clamp-2 pr-2">{exp.description}</span>
                  <span className="font-bold text-rose-600 whitespace-nowrap bg-rose-50 px-2 py-1 rounded-lg text-sm">
                    -{Number(exp.amount).toLocaleString()} ฿
                  </span>
                </div>
                
                <div className="text-xs text-slate-400 mb-3 flex items-center gap-1">
                  {new Date(exp.created_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute:'2-digit' })}
                </div>

                <div className="mt-auto pt-3 border-t border-slate-100 flex justify-between items-center">
                  {exp.receipt_url ? (
                    <button 
                      onClick={() => setLightboxImg(exp.receipt_url)}
                      className="text-indigo-600 hover:text-indigo-700 text-xs font-medium flex items-center gap-1 bg-indigo-50 px-2 py-1 rounded-md"
                    >
                      <ImageIcon size={14} /> ดูใบเสร็จ
                    </button>
                  ) : (
                    <span className="text-slate-400 text-xs flex items-center gap-1"><X size={12} /> ไม่มีรูป</span>
                  )}

                  {isLoggedIn && (
                    <button 
                      onClick={() => handleDeleteExpense(exp.id)}
                      className="text-slate-300 hover:text-rose-500 p-1 transition-colors"
                      title="ลบรายจ่ายนี้"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Expense Modal */}
      {isExpenseModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto"
          >
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white sticky top-0 z-10">
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <Receipt className="text-rose-500" size={24} />
                บันทึกการใช้จ่าย
              </h2>
              <button onClick={() => setIsExpenseModalOpen(false)} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">จำนวนเงิน (บาท) <span className="text-rose-500">*</span></label>
                <input
                  type="number"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="เช่น 500"
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">รายละเอียด <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder="เช่น ซื้อไม้กวาด, ถุงดำ, ค่ากีฬาสี..."
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 text-slate-800"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">แนบรูปใบเสร็จ / หลักฐาน (ถ้ามี)</label>
                <label className={`block w-full border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors relative ${expPreview ? 'border-rose-300 bg-rose-50' : 'border-slate-300 hover:border-rose-400 hover:bg-slate-50'}`}>
                  {expPreview ? (
                    <div className="relative group">
                      <img src={expPreview} alt="Preview" className="max-h-40 mx-auto rounded-lg object-contain" />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-lg text-white font-medium text-sm">
                        เปลี่ยนรูป
                      </div>
                    </div>
                  ) : (
                    <div className="py-4">
                      <Camera size={32} className="mx-auto text-slate-400 mb-2" />
                      <span className="text-slate-500 text-sm font-medium">คลิกเพื่อเลือกรูปภาพ</span>
                    </div>
                  )}
                  <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                </label>
              </div>

              <div className="pt-2">
                <button
                  onClick={submitExpense}
                  className="w-full py-3 px-4 bg-rose-500 text-white rounded-xl font-bold hover:bg-rose-600 transition-colors shadow-sm"
                >
                  บันทึกข้อมูล
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Edit Student Amount Modal */}
      {editingStudent && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden"
          >
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white">
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <Settings className="text-amber-500" size={24} />
                แก้ไขยอดเงิน เลขที่ {editingStudent.num}
              </h2>
              <button onClick={() => setEditingStudent(null)} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">จำนวนเงินที่จ่าย (บาท)</label>
                <input
                  type="number"
                  value={editStudentAmount}
                  onChange={(e) => setEditStudentAmount(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium text-slate-800 text-center text-lg"
                />
                <p className="text-xs text-slate-500 mt-2 text-center">หากใส่ 0 จะถือว่ายังไม่ได้จ่ายเงิน</p>
              </div>

              <div className="pt-2 flex gap-3">
                <button 
                  onClick={() => setEditingStudent(null)}
                  className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-xl transition-colors"
                >
                  ยกเลิก
                </button>
                <button 
                  onClick={submitEditStudent}
                  className="flex-1 px-4 py-3 bg-amber-500 hover:bg-amber-600 text-white font-medium rounded-xl transition-colors shadow-sm"
                >
                  บันทึก
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Settings Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto"
          >
            {/* Tab Navigation Header */}
            <div className="flex border-b border-slate-200 px-6 bg-slate-50/60">
              <button
                type="button"
                onClick={() => setModalTab('adjust')}
                className={`py-3 px-3 sm:px-4 text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                  modalTab === 'adjust'
                    ? 'border-indigo-600 text-indigo-600 bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <HandCoins size={15} />
                <span>ปรับยอดเงิน</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('dates')}
                className={`py-3 px-3 sm:px-4 text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                  modalTab === 'dates'
                    ? 'border-indigo-600 text-indigo-600 bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Calendar size={15} />
                <span>รอบวันที่</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('reset')}
                className={`py-3 px-3 sm:px-4 text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                  modalTab === 'reset'
                    ? 'border-rose-600 text-rose-600 bg-white'
                    : 'border-transparent text-slate-500 hover:text-rose-600'
                }`}
              >
                <RotateCcw size={15} />
                <span>รีเซ็ตเริ่มรอบใหม่</span>
              </button>
            </div>
            
            <div className="p-6 space-y-6">
              {/* TAB 1: ADJUSTMENT */}
              {modalTab === 'adjust' && (
                <div className="space-y-6 animate-in fade-in duration-150">
                  <div className="bg-slate-50 p-4 rounded-2xl space-y-2 text-sm border border-slate-100">
                    <div className="flex justify-between text-slate-600">
                      <span>เงินที่เก็บได้จริง (จากตารางติ๊ก):</span>
                      <span className="font-semibold text-slate-800">{localFundsStats.sumPaid.toLocaleString()} ฿</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>ยอดปรับฐาน / ยอดยกมา:</span>
                      <span className={`font-semibold ${localFundsStats.adjustment < 0 ? 'text-rose-500' : localFundsStats.adjustment > 0 ? 'text-emerald-500' : 'text-slate-400'}`}>
                        {localFundsStats.adjustment > 0 ? '+' : ''}{localFundsStats.adjustment.toLocaleString()} ฿
                      </span>
                    </div>
                    <div className="flex justify-between text-rose-600">
                      <span>หักรายจ่ายทั้งหมด:</span>
                      <span className="font-semibold">-{localFundsStats.sumExpenses.toLocaleString()} ฿</span>
                    </div>
                    <div className="border-t border-slate-200 pt-2 mt-2 flex justify-between font-bold text-base text-slate-800">
                      <span>ยอดเงินสุทธิปัจจุบัน:</span>
                      <span className="text-indigo-600">{localFundsStats.totalFunds.toLocaleString()} ฿</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-3">ต้องการทำอะไร?</label>
                    <div className="grid grid-cols-3 gap-2 mb-4">
                      <button 
                        onClick={() => setAdjType('add')}
                        className={`p-3 rounded-xl border-2 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${adjType === 'add' ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}
                      >
                        <Plus size={20} />
                        <span className="text-xs font-medium">ได้เงินเพิ่ม</span>
                      </button>
                      <button 
                        onClick={() => setAdjType('sub')}
                        className={`p-3 rounded-xl border-2 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${adjType === 'sub' ? 'border-rose-500 bg-rose-50 text-rose-700' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}
                      >
                        <Minus size={20} />
                        <span className="text-xs font-medium">จ่ายออก</span>
                      </button>
                      <button 
                        onClick={() => setAdjType('set')}
                        className={`p-3 rounded-xl border-2 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${adjType === 'set' ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}
                      >
                        <Equal size={20} />
                        <span className="text-xs font-medium">ตั้งยอดใหม่</span>
                      </button>
                    </div>

                    <div className="relative">
                      <input
                        type="number"
                        value={adjAmount}
                        onChange={(e) => setAdjAmount(e.target.value)}
                        placeholder={adjType === 'set' ? "ใส่ยอดเงินสุทธิที่ต้องการ..." : "ใส่จำนวนเงิน..."}
                        className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium text-slate-800"
                      />
                      <div className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-medium">บาท</div>
                    </div>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      onClick={resetAdjustment}
                      className="flex-1 py-3 px-4 bg-slate-100 text-slate-600 rounded-xl font-medium hover:bg-slate-200 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RotateCcw size={16} />
                      ล้างยอด
                    </button>
                    <button
                      onClick={submitAdjustment}
                      className="flex-[2] py-3 px-4 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-colors shadow-sm cursor-pointer"
                    >
                      บันทึกยอดเงิน
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: DATE RANGE SETTINGS */}
              {modalTab === 'dates' && (
                <div className="space-y-5 animate-in fade-in duration-150">
                  <div className="p-3.5 bg-indigo-50/70 border border-indigo-100 rounded-2xl text-xs text-indigo-900 space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <CalendarDays size={14} className="text-indigo-600" />
                      <span>กำหนดรอบวันที่เก็บเงินห้อง:</span>
                    </p>
                    <p className="text-slate-600">
                      ระบบจะสร้างช่วงสัปดาห์ใน Dropdown ตามวันที่เริ่มต้นและสิ้นสุดที่กำหนดไว้ด้านล่างนี้โดยอัตโนมัติ
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      วันที่เริ่มเก็บเงินห้อง (Start Date)
                    </label>
                    <input 
                      type="date"
                      value={settingStartDate}
                      onChange={(e) => setSettingStartDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      วันที่สิ้นสุดรอบเก็บเงินห้อง (End Date)
                    </label>
                    <input 
                      type="date"
                      value={settingEndDate}
                      onChange={(e) => setSettingEndDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      วันสอบปลายภาค (Final Exam Date)
                    </label>
                    <input 
                      type="date"
                      value={settingExamDate}
                      onChange={(e) => setSettingExamDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium"
                    />
                    <span className="text-[11px] text-slate-400 mt-1 block">ใช้สำหรับแสดงเวลานับถอยหลังสู่วันสอบ</span>
                  </div>

                  <button
                    onClick={submitSettings}
                    disabled={loading}
                    className="w-full py-3 px-4 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-colors shadow-sm flex justify-center items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {loading ? 'กำลังบันทึก...' : 'บันทึกรอบวันที่เก็บเงิน'}
                  </button>
                </div>
              )}

              {/* TAB 3: RESET SYSTEM CYCLE */}
              {modalTab === 'reset' && (
                <div className="space-y-5 animate-in fade-in duration-150">
                  <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl space-y-2 text-xs">
                    <div className="flex items-center gap-2 text-rose-800 font-bold text-sm">
                      <AlertTriangle size={18} className="text-rose-600 shrink-0" />
                      <span>รีเซ็ตระบบเพื่อเริ่มรอบใหม่</span>
                    </div>
                    <p className="text-slate-700 leading-relaxed">
                      เหมาะสำหรับการเริ่มรอบเทอมใหม่ หรือเริ่มนับสัปดาห์ใหม่ โดยระบบจะ:
                    </p>
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center gap-2 text-emerald-800 font-semibold bg-white/80 p-2 rounded-xl border border-emerald-200">
                        <Check size={14} className="text-emerald-600 shrink-0" />
                        <span>คงยอดเงินคงเหลือปัจจุบัน: <strong>{localFundsStats.totalFunds.toLocaleString()} ฿</strong> (ยกมาเป็นเงินตั้งต้น)</span>
                      </div>
                      <div className="flex items-center gap-2 text-emerald-800 font-semibold bg-white/80 p-2 rounded-xl border border-emerald-200">
                        <Check size={14} className="text-emerald-600 shrink-0" />
                        <span>คงประวัติรายจ่ายทั้งหมด: <strong>{localExpenses.length} รายการ ({localFundsStats.sumExpenses.toLocaleString()} ฿)</strong></span>
                      </div>
                      <div className="flex items-center gap-2 text-rose-700 font-medium bg-white/80 p-2 rounded-xl border border-rose-200">
                        <RotateCcw size={14} className="text-rose-600 shrink-0" />
                        <span>ล้างเฉพาะประวัติการติ๊กเงินของนักเรียน เพื่อเริ่มติ๊กยอด 20฿ ใหม่</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        วันที่เริ่มต้นรอบใหม่ (New Cycle Start Date)
                      </label>
                      <input 
                        type="date"
                        value={resetStartDate}
                        onChange={(e) => setResetStartDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm font-medium"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        วันที่สิ้นสุดรอบใหม่ (New Cycle End Date)
                      </label>
                      <input 
                        type="date"
                        value={resetEndDate}
                        onChange={(e) => setResetEndDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm font-medium"
                      />
                    </div>
                  </div>

                  <div className="pt-2">
                    <label className="block text-xs font-bold text-rose-700 mb-1.5">
                      พิมพ์คำว่า <span className="font-black underline">ยืนยัน</span> เพื่อปลดล็อกปุ่มรีเซ็ต:
                    </label>
                    <input 
                      type="text"
                      value={resetConfirmText}
                      onChange={(e) => setResetConfirmText(e.target.value)}
                      placeholder="พิมพ์ ยืนยัน"
                      className="w-full px-4 py-2.5 bg-white border-2 border-rose-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 text-center font-bold text-slate-800"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleResetCycle}
                    disabled={resetConfirmText.trim() !== 'ยืนยัน' || isResettingCycle}
                    className="w-full py-3.5 px-4 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-sm shadow-md transition-all flex justify-center items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <RotateCcw size={16} />
                    {isResettingCycle ? 'กำลังรีเซ็ตระบบ...' : 'ยืนยันรีเซ็ตรอบเก็บเงินใหม่'}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
      
      {/* Lightbox for Receipts */}
      {lightboxImg && (
        <div 
          className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 cursor-pointer backdrop-blur-sm"
          onClick={() => setLightboxImg(null)}
        >
          <button 
            className="absolute top-6 right-6 text-white/80 hover:text-white bg-white/10 p-2.5 rounded-full backdrop-blur-sm text-lg font-bold"
            onClick={() => setLightboxImg(null)}
          >
            <X size={24} />
          </button>
          <img 
            src={lightboxImg} 
            alt="Receipt" 
            className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </motion.main>
  )
}
