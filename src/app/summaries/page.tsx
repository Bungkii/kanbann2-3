'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  getExamSummaries,
  deleteExamSummary,
  getCurrentStudentForSummaries,
  type SummaryItem,
} from './actions';
import Countdown from '@/components/Countdown';
import {
  BookOpen,
  Download,
  FileText,
  ArrowLeft,
  Upload,
  Clock,
  Image as ImageIcon,
  Search,
  ExternalLink,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  Link as LinkIcon,
  User,
  Edit,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';

// Subject normalization map
const SUBJECT_ALIASES: Record<string, string> = {
  'วิทย์': 'วิทยาศาสตร์',
  'คณิต': 'คณิตศาสตร์',
  'อังกฤษ': 'ภาษาอังกฤษ',
  'สังคม': 'สังคมศึกษา',
  'ไทย': 'ภาษาไทย',
};

function normalizeSubject(subject: string): string {
  return SUBJECT_ALIASES[subject] || subject;
}

function getFileType(url: string): 'pdf' | 'image' {
  const lower = url.toLowerCase();
  if (lower.includes('.pdf')) return 'pdf';
  return 'image';
}

function timeAgo(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 30) {
    return date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
  }
  if (diffDays > 0) return `${diffDays} วันที่แล้ว`;
  if (diffHours > 0) return `${diffHours} ชม.ที่แล้ว`;
  if (diffMins > 0) return `${diffMins} นาทีที่แล้ว`;
  return 'เมื่อกี้';
}

export default function SummariesPage() {
  const [summaries, setSummaries] = useState<SummaryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [lightboxImgs, setLightboxImgs] = useState<string[]>([]);
  const [lightboxIdx, setLightboxIdx] = useState(0);
  const [currentStudent, setCurrentStudent] = useState<{
    student_id: string;
    full_name: string;
    nickname: string;
    role: string;
    canManageAll: boolean;
  } | null>(null);
  const [finalExamDate, setFinalExamDate] = useState('2026-12-18T00:00:00+07:00');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const supabase = createClient();

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const student = await getCurrentStudentForSummaries();
        if (student) setCurrentStudent(student);
      } catch (e) {
        console.error('Error fetching student session:', e);
      }
    };
    const fetchSettings = async () => {
      try {
        const { data } = await supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'final_exam_date')
          .single();
        if (data?.value) setFinalExamDate(`${data.value}T00:00:00+07:00`);
      } catch {}
    };
    fetchUser();
    fetchSettings();
    fetchSummaries();
  }, [supabase]);

  const fetchSummaries = async () => {
    setIsLoading(true);
    const result = await getExamSummaries();
    if (result.summaries) {
      setSummaries(result.summaries);
    }
    setIsLoading(false);
  };

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`คุณต้องการลบสรุปสอบ "${title}" ใช่หรือไม่?`)) {
      return;
    }

    setDeletingId(id);
    const toastId = toast.loading('กำลังลบสรุปสอบ...');

    try {
      const res = await deleteExamSummary(id);
      if (res.error) {
        toast.error(res.error, { id: toastId });
        return;
      }
      toast.success('ลบสรุปสอบสำเร็จแล้ว', { id: toastId });
      setSummaries((prev) => prev.filter((s) => s.id !== id));
    } catch (err: any) {
      toast.error(err.message || 'เกิดข้อผิดพลาดในการลบ', { id: toastId });
    } finally {
      setDeletingId(null);
    }
  };

  const subjects = useMemo(() => {
    const set = new Set(summaries.map((s) => normalizeSubject(s.subject)));
    return Array.from(set).sort();
  }, [summaries]);

  const filtered = useMemo(() => {
    return summaries.filter((s) => {
      const matchSearch =
        !searchQuery ||
        s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.description || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.uploader_name || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchSubject = !selectedSubject || normalizeSubject(s.subject) === selectedSubject;
      return matchSearch && matchSubject;
    });
  }, [summaries, searchQuery, selectedSubject]);

  const getUrls = (summary: SummaryItem): string[] => {
    if (summary.file_urls && summary.file_urls.length > 0) return summary.file_urls;
    if (summary.file_url) return [summary.file_url];
    return [];
  };

  const openLightbox = (images: string[], startIdx: number) => {
    setLightboxImgs(images);
    setLightboxIdx(startIdx);
  };

  const closeLightbox = () => {
    setLightboxImgs([]);
    setLightboxIdx(0);
  };

  const goLightboxPrev = useCallback(() => {
    setLightboxIdx((prev) => (prev > 0 ? prev - 1 : lightboxImgs.length - 1));
  }, [lightboxImgs.length]);

  const goLightboxNext = useCallback(() => {
    setLightboxIdx((prev) => (prev < lightboxImgs.length - 1 ? prev + 1 : 0));
  }, [lightboxImgs.length]);

  // Keyboard navigation for lightbox
  useEffect(() => {
    if (lightboxImgs.length === 0) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') goLightboxPrev();
      if (e.key === 'ArrowRight') goLightboxNext();
      if (e.key === 'Escape') closeLightbox();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxImgs.length, goLightboxPrev, goLightboxNext]);

  const handleSaveImage = async (url: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `summary_${Date.now()}.${url.split('.').pop()?.split('?')[0] || 'jpg'}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(blobUrl);
      document.body.removeChild(a);
    } catch {
      window.open(url, '_blank');
    }
  };

  return (
    <motion.main
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="min-h-screen bg-slate-50 p-4 md:p-8"
    >
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header & Navigation */}
        <div className="flex items-center justify-between mb-2">
          <Link
            href="/"
            className="text-slate-500 hover:text-slate-800 transition-colors flex items-center gap-2 bg-white px-4 py-2 rounded-full shadow-sm border border-slate-200"
          >
            <ArrowLeft size={16} />
            กลับหน้าหลัก
          </Link>
          <Link
            href="/summaries/upload"
            className="bg-rose-500 hover:bg-rose-600 text-white font-semibold px-6 py-2.5 rounded-full shadow-md shadow-rose-500/20 transition-all flex items-center gap-2 hover:shadow-rose-500/40 hover:-translate-y-0.5"
          >
            <Upload size={18} />
            แชร์สรุปสอบ
          </Link>
        </div>

        {/* Hero Section */}
        <div className="bg-gradient-to-br from-rose-600 via-pink-600 to-orange-500 rounded-[2.5rem] p-8 md:p-14 shadow-2xl relative overflow-hidden ring-1 ring-white/20">
          <div className="absolute top-0 right-0 -mt-20 -mr-20 w-80 h-80 bg-white opacity-10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute bottom-0 left-0 -mb-20 -ml-20 w-80 h-80 bg-orange-400 opacity-20 rounded-full blur-3xl pointer-events-none"></div>

          <div className="relative z-10 flex flex-col lg:flex-row items-center gap-10 lg:gap-16">
            <div className="flex-1 text-center lg:text-left">
              <div className="inline-flex bg-white/20 text-white p-4 rounded-2xl mb-6 backdrop-blur-md shadow-inner shadow-white/20 ring-1 ring-white/30">
                <BookOpen size={48} strokeWidth={1.5} />
              </div>
              <h1 className="text-4xl md:text-6xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-white to-rose-100 mb-6 drop-shadow-sm leading-tight">
                คลังสรุปสอบ<br className="hidden md:block" />กลางภาค 2/69
              </h1>
              <p className="text-rose-100 text-lg md:text-xl max-w-2xl mx-auto lg:mx-0 mb-8 font-medium leading-relaxed">
                จุดรวมสรุปเนื้อหาสอบกลางภาค อ่านฟรี โหลดฟรี เพื่อห้อง 3 ทุกท่าน แชร์สรุปของคุณเพื่อช่วยเพื่อนๆ ได้เลย!
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur-xl p-8 rounded-3xl border border-white/20 flex flex-col items-center w-full max-w-sm shrink-0 shadow-[0_8px_32px_0_rgba(31,38,135,0.2)]">
              <div className="bg-rose-500/50 p-3 rounded-full mb-4">
                <Clock size={28} className="text-white" />
              </div>
              <h2 className="font-semibold text-xl text-rose-100 mb-3 text-center">นับถอยหลังวันสอบ</h2>
              <div className="text-3xl md:text-4xl font-bold text-white tracking-widest drop-shadow-md">
                <Countdown date={finalExamDate} />
              </div>
            </div>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="space-y-3">
          <div className="relative">
            <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อชีท, วิชา, ผู้สรุป..."
              className="w-full pl-12 pr-4 py-3.5 bg-white rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent shadow-sm text-slate-700 placeholder:text-slate-400 transition-all"
            />
          </div>

          <div className="relative w-full sm:w-64">
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full appearance-none bg-white rounded-2xl border border-slate-200 px-4 py-3 pr-10 focus:outline-none focus:ring-2 focus:ring-rose-500 text-slate-700 shadow-sm cursor-pointer"
            >
              <option value="">วิชาทั้งหมด</option>
              {subjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
            <ChevronDown
              size={18}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
          </div>
        </div>

        {/* Summaries List */}
        <div>
          {isLoading ? (
            <div className="flex justify-center items-center py-20">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-rose-500"></div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-slate-100 shadow-sm">
              <div className="bg-slate-50 text-slate-400 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4">
                <FileText size={32} />
              </div>
              <h3 className="text-xl font-bold text-slate-700 mb-2">
                {summaries.length === 0 ? 'ยังไม่มีสรุปสอบเลย' : 'ไม่พบผลลัพธ์'}
              </h3>
              <p className="text-slate-500 mb-6">
                {summaries.length === 0
                  ? 'มาเป็นคนแรกที่แชร์ความรู้ให้เพื่อนๆ กันเถอะ!'
                  : 'ลองเปลี่ยนคำค้นหาหรือตัวกรองวิชาดูนะ'}
              </p>
              {summaries.length === 0 && (
                <Link
                  href="/summaries/upload"
                  className="inline-flex items-center gap-2 bg-rose-50 text-rose-600 font-medium px-6 py-3 rounded-full hover:bg-rose-100 transition-colors"
                >
                  <Upload size={20} />
                  แชร์สรุปสอบเลย!
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filtered.map((summary) => {
                const isLink = summary.attachment_type === 'link';
                const urls = getUrls(summary);
                const pdfUrls = urls.filter((u) => getFileType(u) === 'pdf');
                const imageUrls = isLink ? [] : urls.filter((u) => getFileType(u) === 'image');
                const firstUrl = isLink ? summary.link_url || summary.file_url : urls[0];

                const canManageThis =
                  currentStudent &&
                  (currentStudent.canManageAll ||
                    summary.uploader_id === currentStudent.student_id ||
                    summary.uploader_id === `student_${currentStudent.student_id}`);

                return (
                  <div
                    key={summary.id}
                    className="bg-white rounded-3xl border border-slate-100 shadow-sm hover:shadow-xl hover:shadow-rose-100/50 hover:-translate-y-1 transition-all duration-300 flex flex-col h-full group relative overflow-hidden"
                  >
                    <div className="absolute top-0 right-0 w-24 h-24 bg-rose-50 rounded-bl-full -z-0 opacity-50 group-hover:scale-110 transition-transform duration-500 pointer-events-none"></div>

                    {/* Action buttons (Edit/Delete) */}
                    {canManageThis && (
                      <div className="absolute top-4 left-4 z-10 flex gap-1.5">
                        <Link
                          href={`/summaries/edit/${summary.id}`}
                          className="bg-white/90 hover:bg-white text-slate-600 hover:text-amber-500 p-2 rounded-full backdrop-blur-sm transition-all shadow-sm border border-slate-100"
                          title="แก้ไขสรุปสอบ"
                        >
                          <Edit size={15} />
                        </Link>
                        <button
                          onClick={() => handleDelete(summary.id, summary.title)}
                          disabled={deletingId === summary.id}
                          className="bg-white/90 hover:bg-white text-slate-600 hover:text-red-500 p-2 rounded-full backdrop-blur-sm transition-all shadow-sm border border-slate-100 cursor-pointer disabled:opacity-50"
                          title="ลบสรุปสอบนี้"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    )}

                    {/* Open link icon */}
                    {firstUrl && (
                      <a
                        href={firstUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="absolute top-4 right-4 text-slate-400 hover:text-rose-500 bg-white/90 hover:bg-white p-2 rounded-full backdrop-blur-sm transition-all z-10 shadow-sm border border-slate-100"
                        title="เปิดไฟล์"
                      >
                        <ExternalLink size={16} />
                      </a>
                    )}

                    {/* Image thumbnails */}
                    {imageUrls.length > 0 && (
                      <div
                        className={`grid ${
                          imageUrls.length === 1
                            ? 'grid-cols-1'
                            : imageUrls.length === 2
                            ? 'grid-cols-2'
                            : 'grid-cols-3'
                        } gap-0.5 rounded-t-2xl overflow-hidden`}
                      >
                        {imageUrls.slice(0, 3).map((url, i) => (
                          <div
                            key={i}
                            className="relative aspect-[4/3] cursor-pointer overflow-hidden"
                            onClick={() => openLightbox(imageUrls, i)}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={`Preview ${i + 1}`}
                              className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                            />
                            {i === 2 && imageUrls.length > 3 && (
                              <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                                <span className="text-white font-bold text-lg">
                                  +{imageUrls.length - 3}
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Link type indicator */}
                    {isLink && (
                      <div className="bg-blue-50 rounded-t-2xl p-6 flex items-center justify-center">
                        <LinkIcon className="w-12 h-12 text-blue-400" strokeWidth={1.5} />
                      </div>
                    )}

                    <div className="p-5 flex flex-col flex-1">
                      {/* Title */}
                      <h3 className="text-lg font-bold text-slate-800 mb-3 pr-8 group-hover:text-rose-600 transition-colors line-clamp-2">
                        {summary.title}
                      </h3>

                      {/* Tags */}
                      <div className="flex flex-wrap gap-2 mb-3">
                        <span className="bg-rose-50 text-rose-600 text-xs font-semibold px-2.5 py-1 rounded-full">
                          {normalizeSubject(summary.subject)}
                        </span>
                        <span className="bg-sky-50 text-sky-600 text-xs font-semibold px-2.5 py-1 rounded-full">
                          เทอม {summary.term || '2/69'}
                        </span>
                        {summary.uploader_name && (
                          <span className="bg-indigo-50 text-indigo-600 text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
                            <User size={10} /> By {summary.uploader_name}
                          </span>
                        )}
                        {isLink && (
                          <span className="bg-blue-50 text-blue-600 text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
                            <LinkIcon size={10} /> ลิงก์
                          </span>
                        )}
                        {pdfUrls.length > 0 && (
                          <span className="bg-amber-50 text-amber-600 text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
                            <FileText size={12} /> PDF
                          </span>
                        )}
                        {imageUrls.length > 0 && (
                          <span className="bg-violet-50 text-violet-600 text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
                            <ImageIcon size={12} /> {imageUrls.length} รูป
                          </span>
                        )}
                      </div>

                      {/* Description */}
                      {summary.description && (
                        <p className="text-slate-500 text-sm mb-4 line-clamp-2 leading-relaxed">
                          {summary.description}
                        </p>
                      )}

                      {/* Footer */}
                      <div className="mt-auto pt-3 border-t border-slate-50 flex items-center justify-between text-xs text-slate-400">
                        <div className="flex items-center gap-3">
                          <span className="flex items-center gap-1">
                            📅 {timeAgo(summary.created_at)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {isLink ? (
                            <a
                              href={summary.link_url || summary.file_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="bg-blue-500 hover:bg-blue-600 text-white text-xs font-medium px-3 py-1.5 rounded-full transition-colors flex items-center gap-1"
                            >
                              <ExternalLink size={12} />
                              เปิดลิงก์
                            </a>
                          ) : (
                            <>
                              {pdfUrls.length > 0 && (
                                <a
                                  href={pdfUrls[0]}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="bg-rose-500 hover:bg-rose-600 text-white text-xs font-medium px-3 py-1.5 rounded-full transition-colors flex items-center gap-1"
                                >
                                  <FileText size={12} />
                                  เปิด PDF
                                </a>
                              )}
                              {imageUrls.length > 0 && !pdfUrls.length && (
                                <button
                                  onClick={() => openLightbox(imageUrls, 0)}
                                  className="bg-rose-500 hover:bg-rose-600 text-white text-xs font-medium px-3 py-1.5 rounded-full transition-colors flex items-center gap-1 cursor-pointer"
                                >
                                  <ImageIcon size={12} />
                                  ดูรูป
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Enhanced Lightbox with Arrow Navigation & Save */}
      {lightboxImgs.length > 0 && (
        <div
          className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4 backdrop-blur-md"
          onClick={closeLightbox}
        >
          {/* Close button */}
          <button aria-label="ปิดรูปภาพ"
            className="absolute top-6 right-6 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 p-3 rounded-full backdrop-blur-sm transition-all z-20 cursor-pointer"
            onClick={closeLightbox}
          >
            <X size={24} />
          </button>

          {/* Counter */}
          <div className="absolute top-6 left-1/2 -translate-x-1/2 text-white/80 bg-white/10 backdrop-blur-sm px-4 py-2 rounded-full text-sm font-medium z-20">
            {lightboxIdx + 1} / {lightboxImgs.length}
          </div>

          {/* Prev Arrow */}
          {lightboxImgs.length > 1 && (
            <button
              className="absolute left-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 p-3 rounded-full backdrop-blur-sm transition-all z-20 cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                goLightboxPrev();
              }}
            >
              <ChevronLeft size={28} />
            </button>
          )}

          {/* Next Arrow */}
          {lightboxImgs.length > 1 && (
            <button
              className="absolute right-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 p-3 rounded-full backdrop-blur-sm transition-all z-20 cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                goLightboxNext();
              }}
            >
              <ChevronRight size={28} />
            </button>
          )}

          {/* Image */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxImgs[lightboxIdx]}
            alt={`Image ${lightboxIdx + 1}`}
            className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />

          {/* Bottom Controls */}
          <div
            className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-4 z-20"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Save Button */}
            <button
              onClick={() => handleSaveImage(lightboxImgs[lightboxIdx])}
              className="flex items-center gap-2 bg-white/20 hover:bg-white/30 text-white font-medium px-5 py-2.5 rounded-full backdrop-blur-sm transition-all cursor-pointer"
            >
              <Download size={18} />
              บันทึกรูป
            </button>

            {/* Dots */}
            {lightboxImgs.length > 1 && (
              <div className="flex gap-2">
                {lightboxImgs.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setLightboxIdx(i)}
                    className={`w-2.5 h-2.5 rounded-full transition-all cursor-pointer ${
                      i === lightboxIdx ? 'bg-white scale-125' : 'bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </motion.main>
  );
}
