'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { updateTaskStatus, deleteTask, updateStudentTaskStatusAction } from '@/app/kanban/actions';
import KanbanColumn from './KanbanColumn';
import TaskCard, { getUrgency } from './TaskCard';
import toast from 'react-hot-toast';

import { updateTaskDetails } from '@/app/kanban/actions';
import { createClient } from '@/utils/supabase/client';
import { Users, User, Trophy } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import dynamic from 'next/dynamic';
import TaskFilterWidget, { TaskFilterState } from './TaskFilterWidget';
import TaskImageCarousel from './TaskImageCarousel';

const HomeworkSolutions = dynamic(() => import('./HomeworkSolutions'), {
  loading: () => <p role="status" className="p-6 text-center text-slate-500">กำลังโหลดเฉลย...</p>,
});

export type Task = {
  id: string;
  subject: string;
  due_date: string;
  details: string;
  image_url: string | null;
  image_urls?: string[] | null;
  teacher_name: string | null;
  submission_method: string | null;
  status: string;
  work_type?: string | null;
  group_size?: number | null;
  max_score?: number | null;
  created_by?: string | null;
};

const COLUMNS = [
  { id: 'todo', title: 'ต้องทำ (Todo)' },
  { id: 'in_progress', title: 'กำลังทำ (In Progress)' },
  { id: 'done', title: 'เสร็จแล้ว (Done)' },
];

export default function KanbanBoard({
  initialTasks,
  isAuthenticated = false,
  canAddTask = false,
  currentStudent,
}: {
  initialTasks: Task[];
  isAuthenticated?: boolean;
  canAddTask?: boolean;
  currentStudent?: any;
}) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [modalTab, setModalTab] = useState<'details' | 'solutions'>('details');
  const [viewMode, setViewMode] = useState<'board' | 'list' | 'category'>('board');
  const [filterSubject, setFilterSubject] = useState<string>('all');
  const [filterState, setFilterState] = useState<TaskFilterState>({
    period: 'year',
    date: new Date().toISOString().split('T')[0],
    sort: 'count',
  });
  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  useEffect(() => {
    if (selectedTask) setModalTab('details');
  }, [selectedTask?.id]);

  useEffect(() => {
    const checkMobile = () => {
      if (window.innerWidth < 768) {
        setViewMode('list');
      }
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    let localStatuses: Record<string, string> = {};
    try {
      const saved = localStorage.getItem('personalTaskStatus');
      if (saved) {
        localStatuses = JSON.parse(saved);
      }
    } catch (e) {
      console.error('Failed to parse personal status', e);
    }

    const mergedTasks = initialTasks.map(task => {
      if (localStatuses[task.id]) {
        return { ...task, status: localStatuses[task.id] };
      }
      return task;
    });

    setTasks(mergedTasks);

    // If currentStudent is available, fetch remote completions to sync
    const effectiveStudentId = currentStudent?.student_id;
    if (effectiveStudentId) {
      fetch(`/api/student-task-completion?studentId=${effectiveStudentId}`)
        .then(res => res.json())
        .then(data => {
          if (data.success && data.completions) {
            const serverStatuses = data.completions as Record<string, string>;
            const updatedMerged = initialTasks.map(task => {
              const status = serverStatuses[task.id] || localStatuses[task.id] || task.status;
              return { ...task, status };
            });
            setTasks(updatedMerged);
            try {
              const combined = { ...localStatuses, ...serverStatuses };
              localStorage.setItem('personalTaskStatus', JSON.stringify(combined));
            } catch {}
          }
        })
        .catch(err => console.warn('Could not sync completions from server:', err));
    }
  }, [initialTasks, currentStudent?.student_id]);

  // ── Realtime subscription — syncs task adds/edits/deletes across all clients ──
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('homework_tasks_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'homework_tasks' },
        (payload) => {
          const { eventType, new: newRecord, old: oldRecord } = payload;

          // Read personal status overrides from localStorage
          let localStatuses: Record<string, string> = {};
          try {
            const saved = localStorage.getItem('personalTaskStatus');
            if (saved) localStatuses = JSON.parse(saved);
          } catch {}

          if (eventType === 'INSERT') {
            const newTask = newRecord as Task;
            // Apply local status override if present
            if (localStatuses[newTask.id]) newTask.status = localStatuses[newTask.id];
            setTasks((prev) => {
              if (prev.some((t) => t.id === newTask.id)) return prev; // avoid duplicate
              return [newTask, ...prev];
            });
          } else if (eventType === 'UPDATE') {
            const updated = newRecord as Task;
            setTasks((prev) =>
              prev.map((t) => {
                if (t.id !== updated.id) return t;
                // Preserve personal local status override
                return { ...updated, status: localStatuses[updated.id] || updated.status };
              })
            );
            // Sync selectedTask modal if open
            setSelectedTask((prev) =>
              prev?.id === updated.id ? { ...prev, ...updated } : prev
            );
          } else if (eventType === 'DELETE') {
            const deletedId = (oldRecord as Task).id;
            setTasks((prev) => prev.filter((t) => t.id !== deletedId));
            setSelectedTask((prev) => (prev?.id === deletedId ? null : prev));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const updateLocalStatus = useCallback((taskId: string, newStatus: string) => {
    setTasks((prevTasks) => {
      const newTasks = prevTasks.map((t) =>
        t.id === taskId ? { ...t, status: newStatus } : t
      );

      try {
        const saved = localStorage.getItem('personalTaskStatus');
        const localStatuses = saved ? JSON.parse(saved) : {};
        localStatuses[taskId] = newStatus;
        localStorage.setItem('personalTaskStatus', JSON.stringify(localStatuses));
      } catch (e) {
        console.error('Failed to save personal status', e);
      }

      return newTasks;
    });

    // Sync to server / database for the student so parent sees it in real-time!
    // Only a signed-in student can sync (the server checks the session cookie).
    if (currentStudent?.student_id) {
      updateStudentTaskStatusAction(taskId, newStatus as any, currentStudent.student_id)
        .then((res) => {
          if (res && res.success === false) {
            toast.error('บันทึกในเครื่องแล้ว แต่ส่งไปฝั่งผู้ปกครองไม่สำเร็จ ลองล็อกอินใหม่อีกครั้งนะ');
          }
        })
        .catch((err) => {
          console.warn('Sync to parent portal failed:', err);
          toast.error('บันทึกในเครื่องแล้ว แต่ส่งไปฝั่งผู้ปกครองไม่สำเร็จ (เช็คอินเทอร์เน็ต)');
        });
    }

    if (newStatus === 'done') {
      toast.success(
        currentStudent
          ? `🎉 ทำงานเสร็จแล้ว! สถานะอัปเดตไปขึ้นที่ฝั่งผู้ปกครองแล้วนะ`
          : 'งานเสร็จแล้วจ้า! (บันทึกในเครื่องนี้ ล็อกอินเพื่อให้ผู้ปกครองเห็นด้วย)',
        { duration: 4000 }
      );
    } else {
      toast.success('อัปเดตสถานะแล้ว');
    }
  }, [currentStudent]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const task = tasks.find((t) => t.id === active.id);
    if (task) setActiveTask(task);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTask(null);

    if (!over) return;

    const taskId = active.id as string;
    const overId = over.id as string;

    const isOverColumn = COLUMNS.some((col) => col.id === overId);
    let newStatus = overId;

    if (!isOverColumn) {
      const overTask = tasks.find((t) => t.id === overId);
      if (overTask) {
        newStatus = overTask.status;
      }
    }

    const taskToMove = tasks.find((t) => t.id === taskId);
    if (taskToMove && taskToMove.status !== newStatus) {
      updateLocalStatus(taskId, newStatus);
    }
  };

  const handleDeleteTask = useCallback((taskId: string) => {
    if (confirm('🚨 คำเตือน: คุณกำลังจะลบงานนี้\n(งานนี้จะถูกซ่อนจากหน้าจอของคุณเท่านั้น ไม่กระทบกับคนอื่น) แน่ใจหรือไม่?')) {
      updateLocalStatus(taskId, 'deleted');
      setSelectedTask(current => current?.id === taskId ? null : current);
    }
  }, [updateLocalStatus]);

  const handleEditSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedTask) return;
    
    setIsSubmitting(true);
    const toastId = toast.loading('กำลังบันทึกข้อมูล...');

    try {
      const formData = new FormData(e.currentTarget);
      const subject = formData.get('subject') as string;
      const due_date = formData.get('due_date') as string;
      const details = formData.get('details') as string;
      const teacher_name = formData.get('teacher_name') as string;
      const submission_method = formData.get('submission_method') as string;
      const max_score = formData.get('max_score') as string;
      const work_type = formData.get('work_type') as string;
      const group_size = work_type === 'group' ? formData.get('group_size') as string : null;
      const imageFile = formData.get('image') as File | null;

      let image_url = selectedTask.image_url;

      if (imageFile && imageFile.size > 0) {
        toast.loading('กำลังอัปโหลดรูปภาพใหม่...', { id: toastId });
        const { uploadImageToImgBB } = await import('@/utils/upload');
        image_url = await uploadImageToImgBB(imageFile);
      }

      toast.loading('กำลังบันทึกลงระบบ...', { id: toastId });
      const updatedData = {
        subject,
        due_date: new Date(due_date).toISOString(),
        details,
        teacher_name: teacher_name || null,
        submission_method: submission_method || null,
        work_type: work_type || 'individual',
        group_size: group_size ? parseInt(group_size) : null,
        max_score: max_score ? parseFloat(max_score) : null,
        image_url
      };

      const res = await updateTaskDetails(selectedTask.id, updatedData);
      if (res.error) throw new Error(res.error);

      // Update local state
      const updatedTask = { ...selectedTask, ...updatedData };
      setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));
      setSelectedTask(updatedTask);
      setIsEditing(false);
      toast.success('อัปเดตงานสำเร็จ!', { id: toastId });
    } catch (error: any) {
      console.error('Error updating task:', error);
      toast.error(`เกิดข้อผิดพลาด: ${error.message || 'ไม่สามารถอัปเดตงานได้'}`, { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleTaskStatus = (task: Task) => {
    const newStatus = task.status === 'done' ? 'todo' : 'done';
    updateLocalStatus(task.id, newStatus);
  };

  const activeTasks = useMemo(() => tasks.filter(t => t.status !== 'deleted'), [tasks]);

  // Category view helpers (must be after activeTasks)
  const uniqueSubjects = useMemo(() => {
    const subjects = [...new Set(activeTasks.map(t => t.subject))];
    return subjects.sort();
  }, [activeTasks]);

  // Filter tasks based on TaskFilterWidget (Period & Date & Sorting)
  const filteredActiveTasks = useMemo(() => {
    let result = [...activeTasks];

    if (filterState.period === 'daily') {
      result = result.filter(t => t.due_date && t.due_date.startsWith(filterState.date));
    } else if (filterState.period === 'monthly') {
      const targetMonth = filterState.date.substring(0, 7);
      result = result.filter(t => t.due_date && t.due_date.startsWith(targetMonth));
    }

    if (filterState.sort === 'name') {
      result.sort((a, b) => a.subject.localeCompare(b.subject, 'th'));
    } else if (filterState.sort === 'latest') {
      result.sort((a, b) => new Date(b.due_date).getTime() - new Date(a.due_date).getTime());
    } else if (filterState.sort === 'count') {
      result.sort((a, b) => {
        const scoreA = a.max_score || 0;
        const scoreB = b.max_score || 0;
        if (scoreA !== scoreB) return scoreB - scoreA;
        return new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
      });
    }

    return result;
  }, [activeTasks, filterState]);

  const categoryGroups = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const sevenDays = new Date(today);
    sevenDays.setDate(sevenDays.getDate() + 7);

    const filtered = filterSubject === 'all'
      ? filteredActiveTasks
      : filteredActiveTasks.filter(t => t.subject === filterSubject);

    const overdue = filtered.filter(t => {
      const d = new Date(t.due_date); d.setHours(0,0,0,0);
      return d < today && t.status !== 'done';
    });
    const urgent = filtered.filter(t => {
      const d = new Date(t.due_date); d.setHours(0,0,0,0);
      return d >= today && d <= sevenDays && t.status !== 'done';
    });
    const far = filtered.filter(t => {
      const d = new Date(t.due_date); d.setHours(0,0,0,0);
      return d > sevenDays && t.status !== 'done';
    });
    const done = filtered.filter(t => t.status === 'done');

    return { overdue, urgent, far, done };
  }, [filteredActiveTasks, filterSubject]);

  const sortedTasks = useMemo(() => {
    return filteredActiveTasks;
  }, [filteredActiveTasks]);

  const tasksByColumn = useMemo(() => COLUMNS.map((col) => ({
    ...col,
    tasks: sortedTasks.filter((t) => t.status === col.id),
  })), [sortedTasks]);

  // Stats for Dashboard
  const totalTasks = activeTasks.length;
  const doneTasks = activeTasks.filter(t => t.status === 'done').length;
  const overdueTasks = activeTasks.filter(t => getUrgency(t)?.level === 'critical').length;
  const progress = totalTasks === 0 ? 0 : Math.round((doneTasks / totalTasks) * 100);

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4 mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-800">สรุปภาพรวมงาน</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">กรองและค้นหารายการการบ้านตามวันที่หรือเงื่อนไข</p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto justify-end">
          <TaskFilterWidget filterState={filterState} onChange={setFilterState} />

          <div className="bg-slate-200 p-1 rounded-xl flex gap-0.5 shrink-0 self-end sm:self-auto">
            <button
              onClick={() => setViewMode('board')}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                viewMode === 'board' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              กระดาน
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                viewMode === 'list' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              ติ๊ก
            </button>
            <button
              onClick={() => setViewMode('category')}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                viewMode === 'category' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              หมวดหมู่
            </button>
          </div>
        </div>
      </div>

      {/* Dashboard Overview */}
      <div className="mb-8 grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col justify-between">
          <span className="text-slate-500 font-medium mb-2">การบ้านทั้งหมด</span>
          <div className="text-4xl font-extrabold text-slate-800">{totalTasks}</div>
        </div>
        <div className="bg-white rounded-2xl p-6 border border-red-100 shadow-[0_0_20px_rgba(239,68,68,0.05)] flex flex-col justify-between relative overflow-hidden">
          <span className="text-red-500 font-bold mb-2 z-10 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
            เกินกำหนดแล้ว
          </span>
          <div className="text-4xl font-extrabold text-red-600 z-10">{overdueTasks}</div>
          <div className="absolute right-[-20px] bottom-[-20px] text-red-100 opacity-30 select-none">
            <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" /><path d="M12 9v4" /><path d="M12 17h.01" /></svg>
          </div>
        </div>
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col justify-between">
          <span className="text-emerald-500 font-medium mb-2">เคลียร์แล้ว</span>
          <div className="text-4xl font-extrabold text-emerald-600">{doneTasks}</div>
        </div>
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col justify-center gap-2">
          <div className="flex justify-between items-end mb-1">
            <span className="text-indigo-600 font-bold">ความคืบหน้า</span>
            <span className="text-2xl font-bold text-indigo-700">{progress}%</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden shadow-inner">
            <div className="bg-indigo-500 h-3 rounded-full transition-all duration-1000 ease-out relative overflow-hidden" style={{ width: `${progress}%` }}>
              <div className="absolute inset-0 bg-white/20 w-full h-full" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.3), transparent)', animation: 'shimmer 2s infinite' }}></div>
            </div>
          </div>
        </div>
      </div>

      {viewMode === 'board' ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="overflow-x-auto w-full pb-6 -mx-4 px-4 sm:mx-0 sm:px-0">
            <div className="flex gap-6 items-start h-full min-w-max">
              {tasksByColumn.map((col) => (
                <KanbanColumn key={col.id} column={col} onDeleteTask={handleDeleteTask} onTaskClick={setSelectedTask} />
              ))}
            </div>
          </div>

          <DragOverlay>
            {activeTask ? <TaskCard task={activeTask} isOverlay /> : null}
          </DragOverlay>
        </DndContext>
      ) : viewMode === 'category' ? (
        <div className="space-y-4">
          {/* Subject filter */}
          <div className="flex flex-wrap gap-2 pb-2">
            <button
              onClick={() => setFilterSubject('all')}
              className={`px-3 py-1.5 rounded-xl text-sm font-medium transition-colors ${
                filterSubject === 'all' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              ทุกวิชา
            </button>
            {uniqueSubjects.map(subject => (
              <button
                key={subject}
                onClick={() => setFilterSubject(subject)}
                className={`px-3 py-1.5 rounded-xl text-sm font-medium transition-colors ${
                  filterSubject === subject ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {subject}
              </button>
            ))}
          </div>

          {/* Overdue section */}
          {categoryGroups.overdue.length > 0 && (
            <CategorySection
              title="🚨 เลยกำหนดแล้ว"
              tasks={categoryGroups.overdue}
              color="red"
              onTaskClick={setSelectedTask}
              onToggle={handleToggleTaskStatus}
            />
          )}

          {/* Urgent section */}
          <CategorySection
            title="⚡ ส่งเร็วๆ นี้ (7 วันหน้า)"
            tasks={categoryGroups.urgent}
            color="amber"
            onTaskClick={setSelectedTask}
            onToggle={handleToggleTaskStatus}
            emptyText="ไม่มีงานที่ต้องส่งใน 7 วันนี้ 🎉"
          />

          {/* Far section */}
          <CategorySection
            title="📅 อีกยาวไกล (มากกว่า 7 วัน)"
            tasks={categoryGroups.far}
            color="slate"
            onTaskClick={setSelectedTask}
            onToggle={handleToggleTaskStatus}
            emptyText="ไม่มีงานระยะยาว"
          />

          {/* Done section */}
          {categoryGroups.done.length > 0 && (
            <CategorySection
              title="✅ เสร็จแล้ว"
              tasks={categoryGroups.done}
              color="emerald"
              onTaskClick={setSelectedTask}
              onToggle={handleToggleTaskStatus}
            />
          )}
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-sm">
          <div className="space-y-3">
            {sortedTasks.map(task => (
              <div
                key={task.id}
                onClick={() => setSelectedTask(task)}
                className={`flex items-start gap-4 p-4 rounded-2xl border transition-all cursor-pointer ${task.status === 'done' ? 'bg-slate-50 border-slate-200 opacity-60' : 'bg-white border-slate-200 shadow-sm hover:border-indigo-300'
                  }`}
              >
                <div className="pt-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleTaskStatus(task);
                    }}
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${task.status === 'done' ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 hover:border-indigo-500'
                      }`}
                  >
                    {task.status === 'done' && (
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                    )}
                  </button>
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className={`font-bold text-lg mb-1 truncate ${task.status === 'done' ? 'text-slate-500 line-through' : 'text-slate-800'}`}>
                    {task.subject}
                  </h4>
                  <p className="text-sm text-slate-500 line-clamp-2 mb-2">{task.details}</p>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="bg-slate-100 text-slate-600 px-2 py-1 rounded-md font-medium">
                      กำหนด: {new Date(task.due_date).toLocaleDateString('th-TH')}
                    </span>
                    {task.teacher_name && (
                      <span className="text-slate-400">
                        คนสั่ง: {task.teacher_name}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {sortedTasks.length === 0 && (
              <div className="text-center py-12 text-slate-500">
                ไม่มีงานในระบบ
              </div>
            )}
          </div>
        </div>
      )}

      {/* Task Modal */}
      <AnimatePresence>
        {selectedTask && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
              onClick={() => setSelectedTask(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh] z-10 relative"
            >
              <div className="p-6 overflow-y-auto">
              <div className="flex justify-between items-start mb-4">
                <h3 className="text-2xl font-bold text-slate-800 pr-4">
                  {isEditing ? 'แก้ไขงาน' : selectedTask.subject}
                </h3>
                <button 
                  onClick={() => {
                    setSelectedTask(null);
                    setIsEditing(false);
                    setImagePreview(null);
                  }} 
                  className="text-slate-400 hover:bg-slate-100 p-2 rounded-full transition-colors shrink-0"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
                </button>
              </div>

              {isEditing ? (
                <form onSubmit={handleEditSubmit} className="flex flex-col gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">ชื่อวิชา</label>
                    <input required name="subject" defaultValue={selectedTask.subject} className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-indigo-500 outline-none" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">กำหนดส่ง</label>
                      <input required type="date" name="due_date" defaultValue={selectedTask.due_date ? new Date(selectedTask.due_date).toISOString().split('T')[0] : ''} className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-indigo-500 outline-none" />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">คนสั่ง</label>
                      <input name="teacher_name" defaultValue={selectedTask.teacher_name || ''} className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-indigo-500 outline-none" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">วิธีการส่งงาน</label>
                    <input name="submission_method" defaultValue={selectedTask.submission_method || ''} placeholder="เช่น ส่งที่โต๊ะ, ส่งในไก่ทวง" className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-indigo-500 outline-none" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">ประเภทงาน</label>
                      <select name="work_type" defaultValue={selectedTask.work_type || 'individual'} className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-indigo-500 outline-none">
                        <option value="individual">งานเดี่ยว</option>
                        <option value="group">งานกลุ่ม</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">จำนวนคน (ถ้ามี)</label>
                      <input type="number" name="group_size" defaultValue={selectedTask.group_size || ''} className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-indigo-500 outline-none" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">คะแนนเต็ม</label>
                    <input type="number" step="0.5" name="max_score" defaultValue={selectedTask.max_score || ''} className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-indigo-500 outline-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">รายละเอียด</label>
                    <textarea required name="details" defaultValue={selectedTask.details} rows={3} className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-indigo-500 outline-none resize-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">เปลี่ยนรูปภาพ (ถ้ามี)</label>
                    <input 
                      ref={fileInputRef}
                      type="file" 
                      name="image" 
                      accept="image/*" 
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onloadend = () => setImagePreview(reader.result as string);
                          reader.readAsDataURL(file);
                        } else {
                          setImagePreview(null);
                        }
                      }}
                      className="hidden" 
                    />
                    <div 
                      className="border-2 border-dashed border-slate-300 rounded-xl p-4 text-center cursor-pointer hover:bg-slate-50 transition-colors"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {(imagePreview || selectedTask.image_url) ? (
                        <img src={imagePreview || selectedTask.image_url!} alt="Preview" className="max-h-40 mx-auto rounded-lg object-contain" />
                      ) : (
                        <span className="text-slate-500 text-sm">คลิกเพื่ออัปโหลดรูปภาพใหม่</span>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-end gap-3 mt-4">
                    <button type="button" onClick={() => setIsEditing(false)} className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-xl transition-colors">ยกเลิก</button>
                    <button type="submit" disabled={isSubmitting} className="px-5 py-2 bg-indigo-600 text-white font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-70 flex items-center gap-2">
                      {isSubmitting && <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>}
                      บันทึกการแก้ไข
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {!isEditing && (
                    <div className="flex gap-4 mb-6 border-b border-slate-200">
                      <button 
                        onClick={() => setModalTab('details')}
                        className={`pb-3 font-bold text-sm border-b-2 transition-colors ${modalTab === 'details' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'}`}
                      >
                        รายละเอียดงาน
                      </button>
                      <button 
                        onClick={() => setModalTab('solutions')}
                        className={`pb-3 font-bold text-sm border-b-2 transition-colors flex items-center gap-1.5 ${modalTab === 'solutions' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'}`}
                      >
                        แนวทาง/ลอก 🚀
                      </button>
                    </div>
                  )}

                  {modalTab === 'details' ? (
                    <>
                      {/* Multi-Image Carousel Slider (เลื่อนๆ รูปภาพได้) */}
                      {((selectedTask.image_urls && selectedTask.image_urls.length > 0) || selectedTask.image_url) && (
                        <div className="mb-6">
                          <TaskImageCarousel
                            images={
                              selectedTask.image_urls && selectedTask.image_urls.length > 0
                                ? selectedTask.image_urls
                                : [selectedTask.image_url!]
                            }
                            alt={selectedTask.subject}
                          />
                        </div>
                      )}

              <div className="bg-indigo-50/50 border border-indigo-100 rounded-2xl p-5 mb-6">
                <h4 className="text-sm font-bold text-indigo-800 mb-2 flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /><polyline points="10 9 9 9 8 9" /></svg>
                  รายละเอียดงาน
                </h4>
                <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">{selectedTask.details}</p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-center">
                  <span className="text-slate-500 block mb-1 font-medium text-xs uppercase tracking-wider">กำหนดส่ง</span>
                  <span className="font-bold text-slate-800 text-base">{new Date(selectedTask.due_date).toLocaleDateString('th-TH', { dateStyle: 'short' })}</span>
                </div>
                {selectedTask.teacher_name && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-center">
                    <span className="text-slate-500 block mb-1 font-medium text-xs uppercase tracking-wider">คุณครูผู้สอน</span>
                    <span className="font-bold text-slate-800 text-base line-clamp-1">{selectedTask.teacher_name}</span>
                  </div>
                )}
                {selectedTask.submission_method && (
                  <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 flex flex-col justify-center">
                    <span className="text-orange-600 block mb-1 font-medium text-xs uppercase tracking-wider">วิธีส่ง</span>
                    <span className="font-bold text-orange-900 text-base line-clamp-1">{selectedTask.submission_method}</span>
                  </div>
                )}
                <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 flex flex-col justify-center">
                  <span className="text-indigo-600 block mb-1 font-medium text-xs uppercase tracking-wider">ประเภทงาน</span>
                  <span className="font-bold text-indigo-900 text-base flex items-center gap-1.5">
                    {selectedTask.work_type === 'group' ? (
                      <><Users size={16} /> งานกลุ่ม {selectedTask.group_size ? `(${selectedTask.group_size} คน)` : ''}</>
                    ) : (
                      <><User size={16} /> งานเดี่ยว</>
                    )}
                  </span>
                </div>
                {selectedTask.max_score != null && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col justify-center">
                    <span className="text-amber-600 block mb-1 font-medium text-xs uppercase tracking-wider">คะแนนเต็ม</span>
                    <span className="font-bold text-amber-900 text-base flex items-center gap-1.5"><Trophy size={16} /> {selectedTask.max_score} คะแนน</span>
                  </div>
                )}
              </div>
                    </>
                  ) : (
                    <HomeworkSolutions taskId={selectedTask.id} />
                  )}
                </>
              )}
            </div>
            
            {!isEditing && (
              <div className="border-t border-slate-100 p-4 bg-slate-50 flex justify-between gap-3 shrink-0">
                {/* Only ranked members can edit: the server rejects everyone else */}
                {(Boolean(currentStudent && ['Leader', 'Finance', 'Admin', 'SuperAdmin'].includes(currentStudent.role)) || canAddTask) ? (
                  <button onClick={() => {
                    setIsEditing(true);
                    setImagePreview(null);
                  }} className="px-5 py-2.5 bg-white border border-indigo-200 text-indigo-700 font-medium rounded-xl hover:bg-indigo-50 transition-colors shadow-sm flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                    แก้ไข
                  </button>
                ) : <div />}
                
                <div className="flex gap-3">
                  <button onClick={() => {
                    navigator.clipboard
                      .writeText(`วิชา: ${selectedTask.subject}\nรายละเอียด: ${selectedTask.details}`)
                      .then(() => toast.success('คัดลอกรายละเอียดแล้ว'))
                      .catch(() => toast.error('คัดลอกไม่สำเร็จ ลองกดค้างที่ข้อความเพื่อคัดลอกเองนะ'));
                  }} className="px-5 py-2.5 bg-white border border-slate-300 text-slate-700 font-medium rounded-xl hover:bg-slate-50 transition-colors shadow-sm flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" /></svg>
                    คัดลอกงาน
                  </button>
                  <button onClick={() => setSelectedTask(null)} className="px-5 py-2.5 bg-indigo-600 text-white font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm">
                    ปิดหน้าต่าง
                  </button>
                </div>
              </div>
            )}
          </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── CategorySection ────────────────────────────────────────────────────────
type CategorySectionProps = {
  title: string;
  tasks: Task[];
  color: 'red' | 'amber' | 'slate' | 'emerald';
  onTaskClick: (task: Task) => void;
  onToggle: (task: Task) => void;
  emptyText?: string;
};

const COLOR_MAP = {
  red:     { section: 'border-red-200 bg-red-50',     badge: 'bg-red-100 text-red-700',     header: 'text-red-700' },
  amber:   { section: 'border-amber-200 bg-amber-50', badge: 'bg-amber-100 text-amber-700', header: 'text-amber-700' },
  slate:   { section: 'border-slate-200 bg-slate-50', badge: 'bg-slate-100 text-slate-600', header: 'text-slate-600' },
  emerald: { section: 'border-emerald-100 bg-emerald-50/50', badge: 'bg-emerald-100 text-emerald-700', header: 'text-emerald-700' },
};

function CategorySection({ title, tasks, color, onTaskClick, onToggle, emptyText }: CategorySectionProps) {
  const [collapsed, setCollapsed] = React.useState(false);
  const c = COLOR_MAP[color];

  return (
    <div className={`rounded-2xl border ${c.section} overflow-hidden`}>
      {/* Header */}
      <button
        onClick={() => setCollapsed(v => !v)}
        className="w-full flex items-center justify-between px-5 py-3 hover:brightness-95 transition"
      >
        <span className={`font-bold text-sm ${c.header} flex items-center gap-2`}>
          {title}
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${c.badge}`}>
            {tasks.length}
          </span>
        </span>
        <svg
          xmlns="http://www.w3.org/2000/svg" width="16" height="16"
          viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          className={`transition-transform ${collapsed ? '-rotate-90' : ''} text-slate-400`}
        >
          <path d="m6 9 6 6 6-6"/>
        </svg>
      </button>

      {/* Body */}
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 space-y-2">
              {tasks.length === 0 && emptyText ? (
                <p className="text-center text-slate-400 text-sm py-4">{emptyText}</p>
              ) : (
                tasks.map(task => (
                  <motion.div
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    key={task.id}
                    onClick={() => onTaskClick(task)}
                    className={`flex items-start gap-3 bg-white rounded-xl border px-4 py-3 cursor-pointer shadow-sm transition-all hover:border-indigo-300 ${
                      task.status === 'done' ? 'opacity-50' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <button
                      onClick={e => { e.stopPropagation(); onToggle(task); }}
                      className={`mt-0.5 w-5 h-5 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors ${
                        task.status === 'done'
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-slate-300 hover:border-indigo-500'
                      }`}
                    >
                      {task.status === 'done' && (
                        <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                      )}
                    </button>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <p className={`font-semibold text-sm ${task.status === 'done' ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                        {task.subject}
                      </p>
                      {task.details && (
                        <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{task.details}</p>
                      )}
                      <div className="flex flex-wrap gap-2 mt-1.5">
                        <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-md">
                          {new Date(task.due_date).toLocaleDateString('th-TH', { dateStyle: 'short' })}
                        </span>
                        {task.submission_method && (
                          <span className="text-xs bg-orange-50 text-orange-600 font-medium px-2 py-0.5 rounded-md">
                            {task.submission_method}
                          </span>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
