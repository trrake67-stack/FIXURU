import { useEffect } from 'react';
import Lenis from 'lenis';
import { measureSections, scrollState } from '../lib/scrollState.ts';

export function useLenis(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;

    const lenis = new Lenis({
      duration: 1.15,
      smoothWheel: true,
      wheelMultiplier: 0.95,
    });
    scrollState.lenis = lenis;
    measureSections();

    const onResize = () => measureSections();
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let lastProgress = window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

    const frame = (time: number) => {
      lenis.raf(time);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      scrollState.velocity = (p - lastProgress) * 60;
      scrollState.progress = p;
      lastProgress = p;
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      lenis.destroy();
      scrollState.lenis = null;
    };
  }, [enabled]);
}
