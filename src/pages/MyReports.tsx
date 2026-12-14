import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Plus, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { api, subscribeEvents, type Complaint } from '../lib/api.ts';
import { CATEGORIES, formatRelativeDate, STATUS_META, statusProgressPct, type ComplaintStatus } from '../lib/civic.ts';
import { Card, CategoryIcon, Empty, Page, PageTitle, Progress, Spinner, StatusTag, Tabs } from '../components/app/ui.tsx';

export function MyReports() {
  const { user } = useAuth();
  const [all, setAll] = useState<Complaint[]>([]);
  const [mine, setMine] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'all' | 'mine'>('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const load = () => {
      api
        .getComplaints()
        .then((res) => {
          setAll(res.complaints);
          setMine(res.myComplaints);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    };
    load();
    return subscribeEvents(() => load());
  }, [user]);

  const source = tab === 'mine' && user ? mine : all;
  const filtered = source.filter((c) => {
    if (statusFilter && c.status !== statusFilter) return false;
    if (categoryFilter && c.category !== categoryFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      c.reference.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(q) ||
      c.address.toLowerCase().includes(q) ||
      String(c.ward_name || '').toLowerCase().includes(q)
    );
  });

  return (
    <Page>
      <PageTitle
        eyebrow="Live Civic Feed"
        title="Bengaluru Reports"
        subtitle="Track every public complaint across all 9 lifecycle stages — from citizen submission to field photo sign-off."
        action={
          <Link to="/report" className="btn-primary">
            <Plus className="w-4 h-4" /> Report Issue
          </Link>
        }
      />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: 'all', label: 'All City Reports', count: all.length },
            ...(user ? [{ id: 'mine' as const, label: 'My Reports', count: mine.length }] : []),
          ]}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search FXR ref, ward, street..."
              className="pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-ink/15 text-xs w-56"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-white border border-ink/15 text-xs font-mono-tech"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-white border border-ink/15 text-xs font-mono-tech"
          >
            <option value="">All Statuses</option>
            {Object.entries(STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : filtered.length === 0 ? (
        <Empty
          title="No Matching Reports"
          body="Adjust your search or status filter, or file a new civic report in your Bengaluru ward."
          actionLabel="File New Report"
          actionTo="/report"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((c) => {
            const st = STATUS_META[c.status as ComplaintStatus] || STATUS_META.registered;
            const pct = statusProgressPct(c.status);
            return (
              <Link key={c.id} to={`/reports/${c.id}`} className="report-card block h-full">
                <Card className="!p-0 overflow-hidden h-full flex flex-col justify-between">
                  <div>
                    {c.photo_data_url ? (
                      <div className="h-44 overflow-hidden bg-ink/10 relative">
                        <img
                          src={c.completion_photo_url && c.status === 'resolved' ? c.completion_photo_url : c.photo_data_url}
                          alt={c.title}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-3 left-3">
                          <StatusTag status={c.status} />
                        </div>
                        <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-ink/80 text-white font-mono-tech text-[10px]">
                          {c.department_id}
                        </span>
                      </div>
                    ) : (
                      <div className="px-5 pt-5 flex items-center justify-between gap-2">
                        <StatusTag status={c.status} />
                        <span className="px-2.5 py-1 rounded-full bg-ink/80 text-white font-mono-tech text-[10px]">
                          {c.department_id}
                        </span>
                      </div>
                    )}
                    <div className="p-5">
                      <div className="flex items-center justify-between font-mono-tech text-[11px] text-muted">
                        <span className="flex items-center gap-1.5">
                          <CategoryIcon category={c.category} className="w-3.5 h-3.5 text-signal" />
                          {c.reference} · {c.category}
                        </span>
                        <span>{formatRelativeDate(c.created_at)}</span>
                      </div>
                      <h3 className="font-bold text-base text-ink mt-2 line-clamp-2">{c.title}</h3>
                      <p className="text-xs text-muted mt-1.5 flex items-center gap-1.5 line-clamp-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-signal" />
                        <span>
                          {c.ward_name ? `Ward ${c.ward_no} (${c.ward_name}) · ` : ''}
                          {c.address}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-3 border-t border-ink/10">
                    <div className="flex items-center justify-between font-mono-tech text-[10px] uppercase text-muted mb-1.5">
                      <span>{c.assigned_worker_name || c.assigned_team_name || 'Queued for dispatch'}</span>
                      <span>{pct}%</span>
                    </div>
                    <Progress pct={pct} color={st.color} />
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </Page>
  );
}
