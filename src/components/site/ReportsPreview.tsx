import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, MapPin } from 'lucide-react';
import { api, subscribeEvents, type Complaint } from '../../lib/api.ts';
import { formatRelativeDate, STATUS_META, statusProgressPct, type ComplaintStatus } from '../../lib/civic.ts';
import { Reveal } from './Reveal.tsx';

export function ReportsPreview() {
  const [items, setItems] = useState<Complaint[]>([]);

  useEffect(() => {
    const load = () => {
      api
        .getComplaints()
        .then((res) => setItems(res.complaints.slice(0, 6)))
        .catch(() => {});
    };
    load();
    return subscribeEvents(() => load());
  }, []);

  return (
    <section id="reports" className="py-20 px-4 sm:px-6 lg:px-12">
      <div className="mx-auto max-w-[1440px]">
        <Reveal>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-signal">
                Live City Feed
              </span>
              <h2 className="font-display text-3xl sm:text-5xl uppercase text-ink mt-2">
                Recent Civic Cases
              </h2>
            </div>
            <Link to="/reports" className="btn-outline">
              View All Reports <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </Reveal>

        {items.length === 0 ? (
          <Reveal>
            <div className="glass-panel rounded-3xl p-10 text-center max-w-xl mx-auto">
              <p className="font-display text-xl uppercase text-ink">No Civic Reports Yet</p>
              <p className="text-sm text-muted mt-2">
                Submit a real street photo from any of Bengaluru&apos;s 369 wards to see live tracking here.
              </p>
              <Link to="/report" className="btn-primary mt-5">
                File First Report
              </Link>
            </div>
          </Reveal>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map((c, idx) => {
              const st = STATUS_META[c.status as ComplaintStatus] || STATUS_META.registered;
              const pct = statusProgressPct(c.status);
              return (
                <Reveal key={c.id} delay={idx * 60}>
                  <Link
                    to={`/reports/${c.id}`}
                    className="report-card glass-panel rounded-3xl overflow-hidden flex flex-col h-full"
                  >
                    {c.photo_data_url && (
                      <div className="h-44 w-full overflow-hidden bg-ink/10 relative">
                        <img
                          src={c.completion_photo_url && c.status === 'resolved' ? c.completion_photo_url : c.photo_data_url}
                          alt={c.title}
                          className="w-full h-full object-cover"
                        />
                        <span
                          className="absolute top-3 left-3 px-2.5 py-1 rounded-full font-mono-tech text-[10px] uppercase tracking-wider font-medium"
                          style={{ backgroundColor: st.bg, color: st.color }}
                        >
                          {st.short}
                        </span>
                        <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-ink/80 text-white font-mono-tech text-[10px] uppercase">
                          {c.department_id}
                        </span>
                      </div>
                    )}
                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-mono-tech text-muted">
                          <span>{c.reference} · {c.category}</span>
                          <span>{formatRelativeDate(c.created_at)}</span>
                        </div>
                        <h3 className="text-base font-bold text-ink mt-2 line-clamp-2">{c.title}</h3>
                        <p className="text-xs text-muted mt-1.5 flex items-center gap-1.5 line-clamp-1">
                          <MapPin className="w-3.5 h-3.5 shrink-0 text-signal" />
                          <span>
                            {c.ward_name ? `Ward ${c.ward_no} (${c.ward_name}) · ` : ''}
                            {c.address}
                          </span>
                        </p>
                      </div>

                      <div className="mt-5 pt-3 border-t border-ink/10">
                        <div className="flex items-center justify-between font-mono-tech text-[10px] uppercase text-muted mb-1.5">
                          <span>Lifecycle Progress</span>
                          <span>{pct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-ink/10 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, backgroundColor: st.color }}
                          />
                        </div>
                      </div>
                    </div>
                  </Link>
                </Reveal>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
