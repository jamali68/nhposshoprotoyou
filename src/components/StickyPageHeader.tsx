/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Sticky Page Header with 50% Compact Frosted-Glass Morph on Scroll.
 * Keeps the Back button and Page Title permanently visible right beneath the top app navbar.
 */

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';

interface StickyPageHeaderProps {
  title: string;
  onBack: () => void;
  rightSlot?: React.ReactNode;
}

export const StickyPageHeader: React.FC<StickyPageHeaderProps> = ({
  title,
  onBack,
  rightSlot
}) => {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const stickyTopRef = useRef<number>(60);
  const [stickyTop, setStickyTop] = useState<number>(60);
  const [isStuck, setIsStuck] = useState<boolean>(false);

  useEffect(() => {
    const getAppHeader = () => document.querySelector('header');

    const measureHeaderHeight = (): number => {
      const headerEl = getAppHeader();
      if (!headerEl) return 60;
      // Use integer layout height (offsetHeight) to avoid subpixel scroll jitter on mobile Chrome
      const h = headerEl.offsetHeight;
      return h > 20 ? h + 4 : 60;
    };

    const updateTop = () => {
      const nextTop = measureHeaderHeight();
      stickyTopRef.current = nextTop;
      setStickyTop(prev => (prev === nextTop ? prev : nextTop));
    };

    updateTop();

    let resizeObserver: ResizeObserver | null = null;
    const headerEl = getAppHeader();
    if (headerEl && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateTop();
      });
      resizeObserver.observe(headerEl);
    }

    let rafId: number | null = null;

    const evaluateStickyState = () => {
      rafId = null;

      if (window.scrollY <= 4) {
        setIsStuck(prev => (prev ? false : prev));
        return;
      }

      const sentinel = sentinelRef.current;
      if (!sentinel) return;

      const sentinelTop = sentinel.getBoundingClientRect().top;
      const threshold = stickyTopRef.current;

      // Generous hysteresis band prevents any rapid toggling near the sticky threshold
      setIsStuck(prev => {
        if (!prev && sentinelTop <= threshold - 6) return true;
        if (prev && sentinelTop >= threshold + 12) return false;
        return prev;
      });
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(evaluateStickyState);
    };

    const handleResize = () => {
      updateTop();
      handleScroll();
    };

    evaluateStickyState();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, []);

  return (
    <>
      {/* Zero-height scroll sentinel placed directly above the sticky bar */}
      <div
        ref={sentinelRef}
        className="!m-0 h-0 w-full pointer-events-none"
        aria-hidden="true"
      />

      {/* Constant-height outer sticky slot so compacting the inner bar NEVER changes document height or triggers scroll-clamping bounce */}
      <div
        style={{ top: `${stickyTop}px` }}
        className="sticky z-[15] !mt-0 h-[58px] pointer-events-none"
      >
        <div
          className={`pointer-events-auto w-full flex items-center justify-between gap-2 transition-[background-color,box-shadow,border-color,padding,border-radius] duration-200 ease-out ${
            isStuck
              ? 'bg-white/90 backdrop-blur-md px-2.5 py-1.5 rounded-xl border border-slate-200/90 shadow-md shadow-slate-900/10 ring-1 ring-slate-900/5'
              : 'h-full bg-white px-3.5 rounded-2xl border border-slate-200/80 shadow-xs'
          }`}
        >
          <button
            type="button"
            onClick={onBack}
            className={`flex items-center shrink-0 bg-[#2c3e50] hover:bg-slate-700 text-white font-bold transition-[padding,border-radius,font-size,background-color] duration-200 cursor-pointer active:scale-95 ${
              isStuck
                ? 'gap-1 px-2.5 py-1 rounded-lg text-[11px] shadow-xs'
                : 'gap-1.5 px-3 py-1.5 rounded-xl text-xs'
            }`}
          >
            <ArrowLeft className={isStuck ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            <span>Back</span>
          </button>

          <h2
            className={`font-black text-slate-800 text-center tracking-tight truncate transition-[font-size] duration-200 ${
              isStuck ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
            }`}
          >
            {title}
          </h2>

          {rightSlot ? (
            <div className="shrink-0 flex items-center">{rightSlot}</div>
          ) : (
            <div className="w-8 shrink-0" />
          )}
        </div>
      </div>
    </>
  );
};
