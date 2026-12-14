import { useOverview } from '../../hooks/useOverview.ts';

export function StatsMarquee() {
  const { data } = useOverview();
  const m = data?.metrics;

  const items = [
    `${m?.wardsCovered ?? 369} BENGALURU WARDS MAPPED`,
    `${m?.totalComplaints ?? 0} CIVIC ISSUES TRACKED LIVE`,
    `${m?.resolvedComplaints ?? 0} REPAIRS SIGNED OFF`,
    `GBA · BWSSB · BESCOM · BSWML`,
    `${m?.avgFirstActionHours ?? 24}H TARGET DISPATCH`,
    `${m?.residentVerifiedPct ?? 100}% CITIZEN VERIFICATION`,
  ];

  return (
    <section
      id="marquee"
      className="py-5 border-y border-ink/12 bg-paper/75 backdrop-blur-md overflow-hidden select-none"
    >
      <div className="marquee-track flex items-center gap-10 whitespace-nowrap">
        {[...items, ...items].map((label, i) => (
          <div key={i} className="flex items-center gap-10">
            <span className="font-display text-lg sm:text-xl tracking-wide text-ink">{label}</span>
            <span className="w-2.5 h-2.5 rounded-full bg-signal inline-block" />
          </div>
        ))}
      </div>
    </section>
  );
}
