'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';

/**
 * Shown once per year to a signed-in student: "Your Wrapped is ready".
 * Dismissed for the year after opening /wrapped or tapping "ไว้ทีหลัง".
 */
export default function WrappedReadyPopup({ nickname, year }: { nickname: string; year: number }) {
  const [open, setOpen] = useState(false);
  const primaryRef = useRef<HTMLAnchorElement>(null);
  const key = `primja_wrapped_seen_${year}`;

  useEffect(() => {
    try {
      if (!localStorage.getItem(key)) {
        const t = setTimeout(() => setOpen(true), 600);
        return () => clearTimeout(t);
      }
    } catch {}
  }, [key]);

  const dismiss = useCallback(() => {
    try {
      localStorage.setItem(key, '1');
    } catch {}
    setOpen(false);
  }, [key]);

  useEffect(() => {
    if (!open) return;
    primaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dismiss();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, dismiss]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/50 p-4 backdrop-blur-sm sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          onClick={dismiss}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wrapped-ready-title"
            className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-[#4e9a62] p-6 pt-8 text-center shadow-2xl"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
            initial={{ y: 40, scale: 0.96 }}
            animate={{ y: 0, scale: 1, transition: { type: 'spring', stiffness: 260, damping: 24 } }}
            exit={{ y: 20, scale: 0.98, transition: { duration: 0.15 } }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mini passport */}
            <div
              aria-hidden="true"
              className="mx-auto flex h-40 w-28 rotate-[-6deg] flex-col items-center justify-between rounded-l-md rounded-r-2xl bg-[#3d4fa3] px-3 py-4 text-[#f3efe4] shadow-[0_18px_30px_-12px_rgba(0,0,0,0.6)]"
              style={{ outline: '1.5px dashed rgba(255,255,255,0.3)', outlineOffset: '-7px' }}
            >
              <span className="text-[9px] font-bold">ม.2/3 · {year}</span>
              <span className="text-center text-[15px] font-black leading-tight">
                HOMEWORK
                <br />
                PASSPORT
              </span>
              <span className="text-[11px] font-semibold">{nickname}</span>
            </div>

            <h2 id="wrapped-ready-title" className="mt-6 text-2xl font-extrabold text-white">
              Wrapped ปี {year} ของคุณพร้อมแล้ว
            </h2>
            <p className="mt-2 text-[15px] leading-relaxed text-white/85">
              ดูว่าปีนี้มีการบ้านกี่งาน ทำเสร็จไปเท่าไหร่ ค้างอยู่กี่งาน แล้วบันทึกรูปไปแชร์ได้เลย
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <Link
                ref={primaryRef}
                href="/wrapped"
                onClick={dismiss}
                className="flex min-h-12 items-center justify-center rounded-2xl bg-[#231f1a] px-5 text-base font-semibold text-white transition-colors hover:bg-black"
              >
                เปิดดูเลย
              </Link>
              <button
                type="button"
                onClick={dismiss}
                className="min-h-11 rounded-2xl px-5 text-[15px] font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white"
              >
                ไว้ทีหลัง
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
