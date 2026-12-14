import Lenis from 'lenis';

export const SECTION_IDS = ['hero', 'marquee', 'workflow', 'reports', 'cta'] as const;

export const scrollState = {
  progress: 0,
  velocity: 0,
  sectionBounds: [] as Array<{ id: string; top: number; height: number }>,
  lenis: null as Lenis | null,
};

export function measureSections() {
  scrollState.sectionBounds = SECTION_IDS.map((id) => {
    const el = document.getElementById(id);
    if (!el) return { id, top: 0, height: 0 };
    const rect = el.getBoundingClientRect();
    return {
      id,
      top: rect.top + window.scrollY,
      height: rect.height,
    };
  });
}

export function sectionIndexAt(progress: number): number {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const y = progress * maxScroll + window.innerHeight * 0.45;
  const bounds = scrollState.sectionBounds;
  for (let i = bounds.length - 1; i >= 0; i -= 1) {
    if (bounds[i].height > 0 && y >= bounds[i].top) return i;
  }
  return 0;
}

export function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  if (scrollState.lenis) {
    scrollState.lenis.scrollTo(el, { duration: 1.15 });
  } else {
    el.scrollIntoView({ behavior: 'smooth' });
  }
}

export function scrollToTop() {
  if (scrollState.lenis) {
    scrollState.lenis.scrollTo(0, { duration: 0.9 });
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
