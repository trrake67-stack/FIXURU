import { Link } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useOverview } from '../../hooks/useOverview.ts';
import { STATUS_META, type ComplaintStatus } from '../../lib/civic.ts';
import { scrollToSection } from '../../lib/scrollState.ts';

export function Hero() {
  const { user, homeFor } = useAuth();
  const { data } = useOverview();

  const metrics = data?.metrics ?? {
    wardsCovered: 369,
    totalComplaints: 0,
    resolvedComplaints: 0,
    resolvedToday: 0,
    citizensCount: 0,
    avgFirstActionHours: 24,
    residentVerifiedPct: 100,
  };

  const latest = data?.recentComplaints?.[0];
  const resolved = data?.recentComplaints?.find((c) => c.status === 'resolved') || data?.recentComplaints?.[1];

  return (
    <section
      id="hero"
      className="relative min-h-screen pt-28 pb-16 px-4 sm:px-6 lg:px-12 flex flex-col justify-between text-white overflow-hidden"
    >
      <div className="mx-auto max-w-[1440px] w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center my-auto">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-3 px-4 py-1.5 rounded-full bg-white/12 border border-white/25 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-white" />
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.22em]">
              Bengaluru Civic Network · {metrics.wardsCovered} Wards Live
            </span>
          </div>

          <h1 className="font-display text-5xl sm:text-7xl xl:text-[5.5rem] leading-[0.94] uppercase">
            FIX YOUR
            <br />
            <span className="text-outline">BENGALURU</span>
            <br />
            STREET.
          </h1>

          <p className="max-w-xl text-base sm:text-lg text-white/88 leading-relaxed">
            Pin potholes, dark streetlights, blocked stormwater drains, or burst water mains on the live ward map.
            AI categorizes your photo, matches your BBMP/GBA ward, and routes straight to field crews.
          </p>

          <div className="flex flex-wrap items-center gap-3.5 pt-2">
            <Link to="/report" className="btn-dark !bg-white !text-ink hover:!bg-paper">
              Report an Issue <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              to={user ? homeFor(user.role) : '/wards'}
              className="btn-outline !text-white !border-white/40 hover:!bg-white/12"
            >
              <MapPin className="w-3.5 h-3.5" />
              {user ? 'Open My Workspace' : 'Explore 369 Wards'}
            </Link>
          </div>
        </div>

        {/* Floating Glass Civic Telemetry Cards */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          <div className="glass-dark rounded-3xl p-5 sm:p-6 text-white">
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-white/65">
                Live City Pulse
              </span>
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-civic-green">
                {metrics.residentVerifiedPct}% Verified
              </span>
            </div>
            <div className="grid grid-cols-3 gap-4 mt-4 pt-4 border-t border-white/12">
              <div>
                <div className="font-display text-2xl sm:text-3xl">{metrics.wardsCovered}</div>
                <div className="font-mono-tech text-[10px] uppercase tracking-wider text-white/60">Wards</div>
              </div>
              <div>
                <div className="font-display text-2xl sm:text-3xl">{metrics.totalComplaints}</div>
                <div className="font-mono-tech text-[10px] uppercase tracking-wider text-white/60">Reports</div>
              </div>
              <div>
                <div className="font-display text-2xl sm:text-3xl">{metrics.resolvedComplaints}</div>
                <div className="font-mono-tech text-[10px] uppercase tracking-wider text-white/60">Resolved</div>
              </div>
            </div>
          </div>

          {latest && (
            <Link
              to={`/reports/${latest.id}`}
              className="glass-dark rounded-2xl p-4 hover:bg-ink/90 transition block"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-signal-hot">
                  Latest Incoming · {latest.reference}
                </span>
                <span className="font-mono-tech text-[10px] uppercase px-2 py-0.5 rounded-full bg-white/12">
                  {STATUS_META[latest.status as ComplaintStatus]?.short || latest.status}
                </span>
              </div>
              <p className="text-sm font-semibold mt-1.5 line-clamp-1">{latest.title}</p>
              <p className="font-mono-tech text-[11px] text-white/65 mt-0.5 line-clamp-1">
                Ward {latest.ward_no || '—'} · {latest.ward_name || latest.address}
              </p>
            </Link>
          )}

          {resolved && (
            <Link
              to={`/reports/${resolved.id}`}
              className="glass-dark rounded-2xl p-4 hover:bg-ink/90 transition block"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-civic-green">
                  Field Proof · {resolved.reference}
                </span>
                <span className="font-mono-tech text-[10px] uppercase px-2 py-0.5 rounded-full bg-civic-green/25 text-emerald-200">
                  {STATUS_META[resolved.status as ComplaintStatus]?.short || resolved.status}
                </span>
              </div>
              <p className="text-sm font-semibold mt-1.5 line-clamp-1">{resolved.title}</p>
              <p className="font-mono-tech text-[11px] text-white/65 mt-0.5 line-clamp-1">
                {resolved.address}
              </p>
            </Link>
          )}
        </div>
      </div>

      {/* Scroll Cue */}
      <button
        type="button"
        onClick={() => scrollToSection('marquee')}
        className="mx-auto mt-10 flex flex-col items-center gap-2 text-white/75 hover:text-white transition cursor-pointer"
      >
        <span className="font-mono-tech text-[10px] uppercase tracking-[0.25em]">Scroll to explore</span>
        <div className="w-[1.5px] h-10 bg-white/25 cue-line" />
      </button>
    </section>
  );
}
