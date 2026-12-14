import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Eye, Map as MapIcon, Phone, ShieldCheck, ThumbsDown, ThumbsUp, Users } from 'lucide-react';
import { api, subscribeEvents, type Complaint } from '../lib/api.ts';
import {
  DEPARTMENTS,
  formatDateTime,
  formatRelativeDate,
  STATUS_META,
  statusProgressPct,
  type ComplaintStatus,
} from '../lib/civic.ts';
import { LiveMap } from '../components/app/LiveMap.tsx';
import { Alert, Card, Page, PageTitle, Progress, Spinner, Stat, StatusTag, Tabs } from '../components/app/ui.tsx';

export function AdminDashboard() {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getAdminOverview>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'dispatch' | 'map' | 'teams'>('dispatch');

  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [wardFilter, setWardFilter] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState('');

  const load = () => {
    api
      .getAdminOverview({ status: statusFilter, department: deptFilter, ward: wardFilter })
      .then((res) => setData(res))
      .catch((err) => setErrMsg(err instanceof Error ? err.message : 'Unable to load admin console.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    return subscribeEvents(() => load());
  }, [statusFilter, deptFilter, wardFilter]);

  if (loading) {
    return (
      <Page>
        <Spinner label="Loading Municipal Oversight Console..." />
      </Page>
    );
  }

  const complaints = data?.complaints || [];
  const selected: Complaint | null = complaints.find((c) => c.id === selectedId) || complaints[0] || null;
  const assignedTeamObj = selected?.assigned_team_id
    ? data?.teams.find((t) => t.id === selected.assigned_team_id) || null
    : null;
  const assignedWorkerObj = selected?.assigned_worker_id
    ? data?.workers.find((w) => w.id === selected.assigned_worker_id) || null
    : null;
  const m = data?.metrics;

  return (
    <Page>
      <PageTitle
        eyebrow="Read-Only Municipal Oversight Console"
        title="Bengaluru Live Operations"
        subtitle="Complaints automatically route to the nearest department Worker Team upon registration. Monitor live progress, Worker Team assignments, completion proof, and citizen verification."
        action={
          <span className="inline-flex items-center gap-2 font-mono-tech text-xs text-ink/80 bg-white border border-ink/15 px-3.5 py-2 rounded-xl whitespace-nowrap shrink-0">
            <Eye className="w-4 h-4 text-signal" /> Read-Only Oversight
          </span>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4 mb-6">
        <Stat label="Total Cases" value={m?.total ?? 0} />
        <Stat label="Open Queue" value={m?.open ?? 0} />
        <Stat label="Resolved" value={m?.resolved ?? 0} />
        <Stat label="Field Workers" value={m?.workersCount ?? 0} />
        <Stat label="Worker Teams" value={m?.teamsCount ?? 0} />
        <Stat label="Citizens" value={data?.citizens.length ?? 0} />
      </div>

      {errMsg && (
        <div className="mb-4">
          <Alert variant="error">{errMsg}</Alert>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: 'dispatch', label: 'Complaints & Worker Teams', count: complaints.length },
            { id: 'map', label: 'Live Ward Map' },
            { id: 'teams', label: 'Worker Teams & Directory', count: data?.teams.length },
          ]}
        />

        {tab === 'dispatch' && (
          <div className="flex flex-wrap gap-2">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white border border-ink/15 text-xs font-mono-tech"
            >
              <option value="">All Departments</option>
              {DEPARTMENTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.id}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white border border-ink/15 text-xs font-mono-tech"
            >
              <option value="">All Statuses</option>
              {Object.entries(STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={wardFilter}
              onChange={(e) => setWardFilter(e.target.value)}
              placeholder="Ward # filter"
              className="px-3 py-2 rounded-xl bg-white border border-ink/15 text-xs font-mono-tech w-32"
            />
          </div>
        )}
      </div>

      {tab === 'map' && (
        <Card className="!p-5">
          <div className="flex items-center gap-2 font-mono-tech text-xs uppercase text-muted mb-3">
            <MapIcon className="w-4 h-4 text-signal" /> Real-time Bengaluru Issue Telemetry
          </div>
          <LiveMap initialWard={wardFilter} />
        </Card>
      )}

      {tab === 'teams' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <div className="flex items-center gap-2 font-mono-tech text-[10px] uppercase tracking-[0.2em] text-signal mb-4">
              <Users className="w-4 h-4" /> Department Worker Teams ({data?.teams.length})
            </div>
            <div className="divide-y divide-ink/10 max-h-[520px] overflow-y-auto">
              {data?.teams.map((t) => {
                const activeCount = complaints.filter(
                  (c) => c.assigned_team_id === t.id && c.status !== 'resolved',
                ).length;
                const resolvedCount = complaints.filter(
                  (c) => c.assigned_team_id === t.id && c.status === 'resolved',
                ).length;
                return (
                  <div key={t.id} className="py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-ink">{t.name}</span>
                      <span className="font-mono-tech text-[10px] text-muted tabular-nums shrink-0">
                        {t.department_id} · Ward {t.ward_no}
                      </span>
                    </div>
                    <div className="text-xs text-muted mt-1 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Crew:{' '}
                        {t.members.length
                          ? t.members
                              .map((mem) => `${mem.full_name}${mem.phone ? ` (${mem.phone})` : ''}`)
                              .join(', ')
                          : 'Unstaffed'}
                      </span>
                      <span className="font-mono-tech text-[10px] tabular-nums text-ink/75">
                        {activeCount} active / {resolvedCount} resolved
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-signal mb-4">
              Registered Field Workers & Citizens
            </div>
            <div className="space-y-4 max-h-[520px] overflow-y-auto">
              <div>
                <h4 className="font-mono-tech text-xs uppercase text-muted mb-2">
                  Field Workers ({data?.workers.length})
                </h4>
                <div className="divide-y divide-ink/10">
                  {data?.workers.map((w) => (
                    <div key={w.id} className="py-2 flex items-center justify-between text-xs gap-2">
                      <div>
                        <div className="font-semibold text-ink">{w.full_name}</div>
                        <div className="text-muted">
                          {w.email}
                          {w.phone ? ` · ${w.phone}` : ''}
                        </div>
                      </div>
                      <span className="font-mono-tech text-[10px] uppercase shrink-0 tabular-nums">
                        {w.department_id} · W{w.ward_no}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-ink/10">
                <h4 className="font-mono-tech text-xs uppercase text-muted mb-2">
                  Citizens ({data?.citizens.length})
                </h4>
                <div className="divide-y divide-ink/10">
                  {data?.citizens.map((cit) => (
                    <div key={cit.id} className="py-2 flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold">{cit.full_name}</span>
                      <span className="text-muted text-right">
                        {cit.email}
                        {cit.phone ? ` · ${cit.phone}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {tab === 'dispatch' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3 max-h-[760px] overflow-y-auto pr-1">
            {complaints.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-left glass-panel rounded-2xl p-4 transition cursor-pointer ${
                  selected?.id === c.id ? 'ring-2 ring-signal bg-white' : 'hover:bg-white/90'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[10px] uppercase text-muted tabular-nums">
                    {c.reference} · {c.department_id} · Ward {c.ward_no || '—'}
                  </span>
                  <StatusTag status={c.status} />
                </div>
                <div className="font-bold text-sm text-ink mt-1.5 line-clamp-1">{c.title}</div>
                <div className="text-xs text-muted mt-1.5 flex items-center justify-between gap-2">
                  <span className="truncate">
                    Worker Team: <strong className="text-ink font-medium">{c.assigned_team_name || 'Auto-routing'}</strong>
                  </span>
                  <span className="font-mono-tech text-[10px] shrink-0 tabular-nums">
                    {formatRelativeDate(c.updated_at)}
                  </span>
                </div>
                {c.assigned_worker_name && (
                  <div className="text-[11px] font-mono-tech text-ink/75 mt-1 truncate">
                    Claimed by: {c.assigned_worker_name}
                  </div>
                )}
              </button>
            ))}
          </div>

          {selected && (
            <div className="lg:col-span-7 space-y-5">
              <Card className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-ink/10">
                  <div>
                    <span className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-signal">
                      {selected.reference} · {selected.category}
                    </span>
                    <h2 className="font-display text-2xl uppercase mt-1">{selected.title}</h2>
                    <p className="text-xs text-muted mt-1">
                      {selected.ward_name ? `Ward ${selected.ward_no} (${selected.ward_name}) · ` : ''}
                      {selected.address}
                    </p>
                    <p className="text-xs font-mono-tech text-ink/75 mt-1">
                      Citizen: {selected.citizen_name} ({selected.citizen_email}
                      {selected.citizen_phone ? ` · ${selected.citizen_phone}` : ''})
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <StatusTag status={selected.status} />
                    <Link to={`/reports/${selected.id}`} className="btn-outline !py-2 !px-3.5 whitespace-nowrap">
                      Public View →
                    </Link>
                  </div>
                </div>

                {/* Auto-Assigned Worker Team & Field Crew Block (Read-Only) */}
                <div className="p-4 rounded-2xl bg-ink/[0.03] border border-ink/10 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-signal">
                      Auto-Assigned Department Worker Team
                    </span>
                    <span className="font-mono-tech text-[10px] text-muted">
                      Routed on registration
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <div className="text-muted font-mono-tech text-[10px] uppercase">Department</div>
                      <div className="font-semibold text-ink mt-0.5">{selected.department_name}</div>
                    </div>
                    <div>
                      <div className="text-muted font-mono-tech text-[10px] uppercase">Assigned Worker Team</div>
                      <div className="font-semibold text-ink mt-0.5">
                        {selected.assigned_team_name || 'Awaiting Worker Team match'}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted font-mono-tech text-[10px] uppercase">Claimed Field Worker</div>
                      <div className="font-semibold text-ink mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>{selected.assigned_worker_name || 'Awaiting claim inside Worker Team'}</span>
                        {assignedWorkerObj?.phone && (
                          <span className="font-mono-tech text-signal inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {assignedWorkerObj.phone}
                          </span>
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted font-mono-tech text-[10px] uppercase">Worker Team Crew Roster</div>
                      <div className="text-ink mt-0.5">
                        {assignedTeamObj?.members.length
                          ? assignedTeamObj.members
                              .map((mem) => `${mem.full_name}${mem.phone ? ` (${mem.phone})` : ''}`)
                              .join(' · ')
                          : 'Department roster active'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Stage Progress & Resident Verification */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-muted">
                      Current Stage · {STATUS_META[selected.status as ComplaintStatus]?.label || selected.status}
                    </span>
                    <span className="font-mono-tech font-semibold tabular-nums">
                      {statusProgressPct(selected.status)}% Complete
                    </span>
                  </div>
                  <Progress
                    pct={statusProgressPct(selected.status)}
                    color={STATUS_META[selected.status as ComplaintStatus]?.color}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs font-mono-tech text-muted">
                    <span className="inline-flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 text-civic-green font-semibold tabular-nums">
                        <ThumbsUp className="w-3.5 h-3.5" /> Fixed ({selected.votes.yes})
                      </span>
                      <span className="inline-flex items-center gap-1 text-signal font-semibold tabular-nums">
                        <ThumbsDown className="w-3.5 h-3.5" /> Needs Work ({selected.votes.no})
                      </span>
                    </span>
                    <span className="tabular-nums">Filed {formatDateTime(selected.created_at)}</span>
                  </div>
                </div>

                {/* Before / After Comparison if present */}
                {(selected.photo_data_url || selected.completion_photo_url) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {selected.photo_data_url && (
                      <div>
                        <span className="font-mono-tech text-[10px] uppercase text-muted block mb-1">
                          Citizen Submission Photo
                        </span>
                        <img
                          src={selected.photo_data_url}
                          alt="Before"
                          className="w-full h-44 object-cover rounded-2xl border border-ink/10"
                        />
                      </div>
                    )}
                    {selected.completion_photo_url && (
                      <div>
                        <span className="font-mono-tech text-[10px] uppercase text-civic-green block mb-1">
                          Worker Team Completion Photo
                        </span>
                        <img
                          src={selected.completion_photo_url}
                          alt="After"
                          className="w-full h-44 object-cover rounded-2xl border border-ink/10"
                        />
                      </div>
                    )}
                  </div>
                )}

                {selected.completion_note && (
                  <div className="p-3.5 rounded-2xl bg-civic-green/10 border border-civic-green/25 text-xs text-ink">
                    <span className="font-mono-tech uppercase text-[10px] text-civic-green font-semibold inline-flex items-center gap-1 mb-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Worker Team Closing Note
                    </span>
                    <div>{selected.completion_note}</div>
                  </div>
                )}

                {/* Read-Only Live Audit Timeline */}
                <div className="pt-4 border-t border-ink/10">
                  <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-muted mb-4">
                    What Happened · Chronological Activity Log ({selected.history.length})
                  </div>
                  <div className="space-y-3.5 max-h-[340px] overflow-y-auto pr-1">
                    {selected.history.map((h) => (
                      <div key={h.id} className="flex gap-3 pb-3 border-b border-ink/10 last:border-b-0 last:pb-0">
                        <div className="w-6 h-6 rounded-full bg-ink text-white flex items-center justify-center shrink-0 mt-0.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-ink">
                              {h.actor_name}{' '}
                              <span className="font-mono-tech font-normal text-[10px] uppercase text-muted">
                                ({h.actor_role})
                              </span>
                            </span>
                            <span className="font-mono-tech text-[10px] text-muted tabular-nums">
                              {formatRelativeDate(h.created_at)}
                            </span>
                          </div>
                          <div className="mt-1">
                            <StatusTag status={h.status} />
                          </div>
                          <p className="text-xs text-ink/85 mt-1.5 leading-relaxed">{h.note}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            </div>
          )}
        </div>
      )}
    </Page>
  );
}
