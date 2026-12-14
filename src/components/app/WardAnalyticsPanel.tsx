import { Link } from 'react-router-dom';
import { Award, CheckCircle2, MapPin, Phone, Users } from 'lucide-react';
import type { CityWardsSummary, WardAnalytics } from '../../lib/api.ts';
import { formatRelativeDate } from '../../lib/civic.ts';
import { Card, Progress, Spinner, StatusTag } from './ui.tsx';

function indexColor(score: number): string {
  if (score >= 90) return '#4f8767';
  if (score >= 82) return '#357a91';
  if (score >= 70) return '#c18a22';
  return '#e8290b';
}

export function WardAnalyticsPanel({
  analytics,
  loading,
  onClear,
}: {
  analytics: WardAnalytics | null;
  loading: boolean;
  onClear: () => void;
}) {
  if (loading) {
    return (
      <Card>
        <Spinner label="Calculating Ward Accountability Index & Graphs..." />
      </Card>
    );
  }

  if (!analytics) return null;

  const { ward, statusBreakdown, categoryBreakdown, departmentBreakdown, trend7d, nearestWorkerTeams, complaints } =
    analytics;
  const ringColor = indexColor(ward.accountability_index);
  const circumference = 2 * Math.PI * 44;
  const dashOffset = circumference - (circumference * ward.accountability_index) / 100;

  const maxStatusCount = Math.max(1, ...statusBreakdown.map((s) => s.count));
  const maxTrendVal = Math.max(1, ...trend7d.map((t) => Math.max(t.filed, t.resolved)));
  const maxCatCount = Math.max(1, ...categoryBreakdown.map((c) => c.count));

  // Build SVG polyline points for 7-day trend
  const chartW = 420;
  const chartH = 140;
  const padX = 28;
  const padY = 18;
  const usableW = chartW - padX * 2;
  const usableH = chartH - padY * 2;
  const xAt = (idx: number) => padX + (idx / Math.max(1, trend7d.length - 1)) * usableW;
  const yAt = (val: number) => padY + usableH - (val / maxTrendVal) * usableH;
  const filedPoints = trend7d.map((d, i) => `${xAt(i)},${yAt(d.filed)}`).join(' ');
  const resolvedPoints = trend7d.map((d, i) => `${xAt(i)},${yAt(d.resolved)}`).join(' ');

  return (
    <div className="space-y-6">
      {/* 1. Ward Accountability Index Hero + 4 Pillar Metrics */}
      <Card className="!p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-ink/10">
          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-signal">
              Ward {ward.ward_no} · {ward.corporation} · {ward.zone} Zone
            </div>
            <h2 className="font-display text-3xl sm:text-4xl uppercase text-ink mt-1">{ward.ward_name}</h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted mt-2 font-mono-tech tabular-nums">
              <span>Population: {ward.population ? ward.population.toLocaleString('en-IN') : '—'}</span>
              <span aria-hidden="true">·</span>
              <span>Area: {ward.area_sq_km} sq.km</span>
              <span aria-hidden="true">·</span>
              <span>Total Issues: {ward.total_complaints}</span>
              <span aria-hidden="true">·</span>
              <span>Open: {ward.open_complaints}</span>
              <span aria-hidden="true">·</span>
              <span>Resolved: {ward.resolved_complaints}</span>
              <span aria-hidden="true">·</span>
              <span>In-Ward Worker Teams: {ward.team_count}</span>
            </div>
          </div>

          <button type="button" onClick={onClear} className="btn-outline !py-2 !px-3.5 whitespace-nowrap shrink-0">
            Show All 369 Wards
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Accountability Index Gauge */}
          <div className="lg:col-span-4 flex items-center gap-5 p-4 rounded-2xl bg-ink/[0.03] border border-ink/10">
            <div className="relative w-28 h-28 shrink-0">
              <svg viewBox="0 0 108 108" className="w-full h-full -rotate-90">
                <circle cx="54" cy="54" r="44" fill="none" stroke="rgba(19,17,9,0.1)" strokeWidth="10" />
                <circle
                  cx="54"
                  cy="54"
                  r="44"
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-3xl text-ink tabular-nums leading-none">
                  {ward.accountability_index}
                </span>
                <span className="font-mono-tech text-[10px] text-muted uppercase mt-0.5">/ 100</span>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-muted">
                <Award className="w-3.5 h-3.5 text-signal" /> Accountability Index
              </div>
              <div className="font-display text-2xl text-ink mt-1">Grade {ward.grade}</div>
              <div className="text-xs text-muted mt-1 leading-relaxed">
                {ward.avg_resolution_hours !== null
                  ? `Avg fix: ${ward.avg_resolution_hours}h`
                  : ward.total_complaints === 0
                    ? 'Zero active backlog'
                    : 'Active repair cycle'}{' '}
                · Yes votes: {ward.verified_yes_votes} / No: {ward.verified_no_votes ?? 0}
              </div>
            </div>
          </div>

          {/* 4 Formula Pillar Bars */}
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl border border-ink/10 bg-white">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-mono-tech uppercase text-[10px] text-muted">Resolution Rate (35% weight)</span>
                <span className="font-mono-tech font-semibold tabular-nums">{ward.resolution_rate_pct ?? 100}%</span>
              </div>
              <Progress pct={ward.resolution_rate_pct ?? 100} color="#4f8767" />
              <div className="text-[11px] text-muted mt-1.5 tabular-nums">
                {ward.resolved_complaints} of {ward.total_complaints} complaints resolved
              </div>
            </div>

            <div className="p-4 rounded-2xl border border-ink/10 bg-white">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-mono-tech uppercase text-[10px] text-muted">SLA Compliance (25% weight)</span>
                <span className="font-mono-tech font-semibold tabular-nums">{ward.sla_compliance_pct}%</span>
              </div>
              <Progress pct={ward.sla_compliance_pct} color="#357a91" />
              <div className="text-[11px] text-muted mt-1.5 tabular-nums">
                Reopened cases: {ward.reopened_complaints ?? 0} · Open: {ward.open_complaints}
              </div>
            </div>

            <div className="p-4 rounded-2xl border border-ink/10 bg-white">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-mono-tech uppercase text-[10px] text-muted">Resident Trust (25% weight)</span>
                <span className="font-mono-tech font-semibold tabular-nums">{ward.citizen_trust_pct ?? 90}%</span>
              </div>
              <Progress pct={ward.citizen_trust_pct ?? 90} color="#c18a22" />
              <div className="text-[11px] text-muted mt-1.5 tabular-nums">
                {ward.verified_yes_votes} Fixed vs {ward.verified_no_votes ?? 0} Needs Work votes
              </div>
            </div>

            <div className="p-4 rounded-2xl border border-ink/10 bg-white">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-mono-tech uppercase text-[10px] text-muted">Worker Team Readiness (15%)</span>
                <span className="font-mono-tech font-semibold tabular-nums">
                  {ward.worker_team_readiness_pct ?? 85}%
                </span>
              </div>
              <Progress pct={ward.worker_team_readiness_pct ?? 85} color="#dc713d" />
              <div className="text-[11px] text-muted mt-1.5 truncate">
                Nearest: {ward.nearest_team_name || 'Department Worker Team'} (
                {ward.nearest_team_km !== null && ward.nearest_team_km !== undefined
                  ? `${ward.nearest_team_km.toFixed(1)} km`
                  : '0.0 km'}
                )
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* 2. Per-Ward Interactive SVG Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Graph A: 7-Day Activity vs Resolution Trend */}
        <Card className="!p-5 flex flex-col justify-between">
          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-signal">
              7-Day Trend Graph
            </div>
            <h3 className="font-display text-xl uppercase mt-1">Filed vs Resolved</h3>
            <div className="flex items-center gap-4 text-[11px] font-mono-tech text-muted mt-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#e8290b] inline-block" /> Filed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#4f8767] inline-block" /> Resolved
              </span>
            </div>
          </div>

          <svg viewBox={`0 0 ${chartW} ${chartH + 22}`} className="w-full h-44 mt-3 overflow-visible">
            {[0, 0.5, 1].map((ratio) => {
              const y = padY + usableH - ratio * usableH;
              const val = Math.round(ratio * maxTrendVal);
              return (
                <g key={ratio}>
                  <line x1={padX} y1={y} x2={chartW - padX} y2={y} stroke="rgba(19,17,9,0.08)" strokeDasharray="3 3" />
                  <text x={4} y={y + 4} fontSize="10" fill="#6f6a5f" fontFamily="monospace">
                    {val}
                  </text>
                </g>
              );
            })}
            <polyline fill="none" stroke="#e8290b" strokeWidth="2.5" points={filedPoints} />
            <polyline fill="none" stroke="#4f8767" strokeWidth="2.5" points={resolvedPoints} />
            {trend7d.map((d, idx) => (
              <g key={d.dateKey}>
                <circle cx={xAt(idx)} cy={yAt(d.filed)} r="3.5" fill="#e8290b" />
                <circle cx={xAt(idx)} cy={yAt(d.resolved)} r="3.5" fill="#4f8767" />
                <text
                  x={xAt(idx)}
                  y={chartH + 12}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#6f6a5f"
                  fontFamily="monospace"
                >
                  {d.label.split(' ')[0]}
                </text>
              </g>
            ))}
          </svg>
        </Card>

        {/* Graph B: Status Pipeline Breakdown */}
        <Card className="!p-5 flex flex-col justify-between">
          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-signal">
              Stage Distribution Graph
            </div>
            <h3 className="font-display text-xl uppercase mt-1">Complaint Pipeline</h3>
          </div>

          <div className="mt-4 space-y-3">
            {statusBreakdown.map((st) => {
              const wPct = Math.round((st.count / maxStatusCount) * 100);
              return (
                <div key={st.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono-tech">
                    <span className="text-ink/80">{st.label}</span>
                    <span className="font-semibold tabular-nums">{st.count}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-ink/8 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${st.count > 0 ? Math.max(8, wPct) : 0}%`, backgroundColor: st.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Graph C: Category & Department Breakdown */}
        <Card className="!p-5 flex flex-col justify-between">
          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-signal">
              Department & Issue Mix
            </div>
            <h3 className="font-display text-xl uppercase mt-1">Category Graph</h3>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="my-auto py-8 text-center space-y-2">
              <div className="text-sm font-semibold text-ink">Zero Active Complaints in Ward {ward.ward_no}</div>
              <p className="text-xs text-muted">
                All 4 departments (GBA, BWSSB, BESCOM, BSWML) remain on standby for automatic nearest Worker Team routing.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {categoryBreakdown.map((cat) => {
                const pct = Math.round((cat.count / maxCatCount) * 100);
                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">
                        {cat.category}{' '}
                        <span className="font-mono-tech text-[10px] text-muted">({cat.dept})</span>
                      </span>
                      <span className="font-mono-tech tabular-nums text-xs">
                        {cat.resolved}/{cat.count} resolved
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-ink/8 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(10, pct)}%`, backgroundColor: cat.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-3 mt-4 border-t border-ink/10 grid grid-cols-4 gap-2 text-center font-mono-tech text-[10px]">
            {departmentBreakdown.map((d) => (
              <div key={d.departmentId} className="p-1.5 rounded-lg bg-ink/[0.03]">
                <div className="text-muted">{d.departmentId}</div>
                <div className="font-bold text-ink tabular-nums text-xs mt-0.5">{d.count}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* 3. Nearest Department Worker Teams & Ward Complaints */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-signal">
                Auto-Routing Dispatch Matrix
              </div>
              <h3 className="font-display text-xl uppercase mt-1">Nearest Department Worker Teams</h3>
            </div>
            <Users className="w-5 h-5 text-signal shrink-0" />
          </div>

          <div className="divide-y divide-ink/10">
            {nearestWorkerTeams.map((wt) => (
              <div key={`${wt.departmentId}-${wt.teamId}`} className="py-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-xs font-bold text-signal">{wt.departmentId}</span>
                  <span className="font-mono-tech text-[11px] tabular-nums text-ink/80">
                    {wt.isSameWard ? '0.0 km (Same Ward)' : `${wt.distanceKm.toFixed(1)} km away`}
                  </span>
                </div>
                <div className="font-semibold text-sm text-ink">{wt.teamName}</div>
                <div className="text-xs text-muted flex flex-wrap items-center gap-x-3 gap-y-1">
                  {wt.members.length > 0 ? (
                    wt.members.map((m) => (
                      <span key={m.id} className="inline-flex items-center gap-1">
                        {m.full_name}
                        {m.phone && (
                          <span className="font-mono-tech text-ink/75 inline-flex items-center gap-0.5">
                            <Phone className="w-3 h-3" /> {m.phone}
                          </span>
                        )}
                      </span>
                    ))
                  ) : (
                    <span>Standby department crew</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-signal">
                Ward {ward.ward_no} Live Records
              </div>
              <h3 className="font-display text-xl uppercase mt-1">
                Complaints & Auto-Assigned Worker Teams ({complaints.length})
              </h3>
            </div>
            <Link to="/report" className="btn-primary !py-2 !px-3.5 whitespace-nowrap">
              Report in Ward {ward.ward_no}
            </Link>
          </div>

          {complaints.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-ink/15 rounded-2xl px-6">
              <CheckCircle2 className="w-7 h-7 text-civic-green mx-auto mb-2" />
              <div className="font-semibold text-sm text-ink">No Open or Historical Complaints in Ward {ward.ward_no}</div>
              <p className="text-xs text-muted mt-1 max-w-md mx-auto">
                If a resident submits a report inside {ward.ward_name}, Fixuru automatically dispatches the nearest
                department Worker Team shown on the left.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-ink/10 max-h-[380px] overflow-y-auto pr-1">
              {complaints.map((c) => (
                <Link
                  key={c.id}
                  to={`/reports/${c.id}`}
                  className="block py-3 hover:bg-ink/[0.03] rounded-xl px-2.5 -mx-2.5 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[10px] uppercase text-muted tabular-nums">
                      {c.reference} · {c.category} · {c.department_id}
                    </span>
                    <StatusTag status={c.status} />
                  </div>
                  <div className="font-bold text-sm text-ink mt-1">{c.title}</div>
                  <div className="text-xs text-muted mt-1 flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-signal shrink-0" />
                      Worker Team: {c.assigned_team_name || 'Auto-routing'}
                    </span>
                    <span className="font-mono-tech text-[10px] tabular-nums">
                      {formatRelativeDate(c.updated_at)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function CitywideWardGraphs({
  citySummary,
  onSelectWard,
  topWards,
  attentionWards,
}: {
  citySummary: CityWardsSummary;
  onSelectWard: (wardNo: string) => void;
  topWards: Array<{ ward_no: string; ward_name: string; corporation: string; accountability_index: number; grade: string; total_complaints: number }>;
  attentionWards: Array<{ ward_no: string; ward_name: string; corporation: string; accountability_index: number; grade: string; open_complaints: number; total_complaints: number }>;
}) {
  const maxCorpWards = Math.max(1, ...citySummary.corporations.map((c) => c.wardCount));
  const maxGradeCount = Math.max(1, ...citySummary.gradeDistribution.map((g) => g.count));
  const maxDeptTotal = Math.max(1, ...citySummary.departmentBreakdown.map((d) => d.total));

  const gradeColors: Record<string, string> = {
    'A+': '#4f8767',
    A: '#357a91',
    B: '#c18a22',
    C: '#dc713d',
    D: '#e8290b',
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 5 Corporations Bar Chart across 369 Wards */}
        <Card className="!p-5">
          <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-signal">
            5 Greater Bengaluru Corporations
          </div>
          <h3 className="font-display text-xl uppercase mt-1">369 Wards & Index by Corp</h3>
          <div className="mt-4 space-y-3.5">
            {citySummary.corporations.map((c) => (
              <div key={c.corporation} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">{c.corporation}</span>
                  <span className="font-mono-tech text-[11px] tabular-nums text-muted">
                    {c.wardCount} wards · Avg {c.avgAccountabilityIndex} · {c.totalComplaints} issues
                  </span>
                </div>
                <div className="h-3 rounded-full bg-ink/8 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-ink"
                    style={{ width: `${Math.round((c.wardCount / maxCorpWards) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* 369-Ward Grade Distribution Histogram */}
        <Card className="!p-5">
          <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-signal">
            All 369 Wards Distribution
          </div>
          <h3 className="font-display text-xl uppercase mt-1">Accountability Grade Tiers</h3>
          <div className="mt-4 space-y-3">
            {citySummary.gradeDistribution.map((g) => (
              <div key={g.grade} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-mono-tech">
                  <span className="font-semibold text-ink">Grade {g.grade}</span>
                  <span className="tabular-nums text-muted">{g.count} wards</span>
                </div>
                <div className="h-3 rounded-full bg-ink/8 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${g.count > 0 ? Math.max(6, Math.round((g.count / maxGradeCount) * 100)) : 0}%`,
                      backgroundColor: gradeColors[g.grade] || '#357a91',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="pt-3 mt-4 border-t border-ink/10 flex items-center justify-between text-xs font-mono-tech text-muted">
            <span>Citywide Mean Accountability Index</span>
            <span className="font-bold text-ink tabular-nums">{citySummary.cityAvgIndex} / 100</span>
          </div>
        </Card>

        {/* Department Worker Team Load Graph */}
        <Card className="!p-5">
          <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-signal">
            Worker Team Auto-Dispatch Load
          </div>
          <h3 className="font-display text-xl uppercase mt-1">Department Performance</h3>
          <div className="mt-4 space-y-3.5">
            {citySummary.departmentBreakdown.map((d) => (
              <div key={d.departmentId} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">
                    {d.departmentId}{' '}
                    <span className="font-mono-tech text-[10px] text-muted">({d.teams} Worker Teams)</span>
                  </span>
                  <span className="font-mono-tech text-[11px] tabular-nums text-muted">
                    {d.resolved} resolved / {d.open} open
                  </span>
                </div>
                <div className="h-3 rounded-full bg-ink/8 overflow-hidden flex">
                  <div
                    className="h-full bg-[#4f8767]"
                    style={{ width: `${Math.round((d.resolved / maxDeptTotal) * 100)}%` }}
                  />
                  <div
                    className="h-full bg-[#e8290b]"
                    style={{ width: `${Math.round((d.open / maxDeptTotal) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Benchmark Clickable Leaderboards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="!p-5">
          <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-civic-green mb-1">
            Highest Accountability Wards
          </div>
          <h3 className="font-display text-xl uppercase mb-3">Top Performing Wards (Click to Inspect)</h3>
          <div className="divide-y divide-ink/10">
            {topWards.map((w) => (
              <button
                key={w.ward_no}
                type="button"
                onClick={() => onSelectWard(w.ward_no)}
                className="w-full text-left py-2.5 px-2 -mx-2 rounded-xl hover:bg-ink/[0.04] flex items-center justify-between gap-3 cursor-pointer"
              >
                <div>
                  <div className="font-semibold text-sm text-ink">
                    #{w.ward_no} {w.ward_name}
                  </div>
                  <div className="text-xs text-muted font-mono-tech">
                    {w.corporation} · {w.total_complaints} reports
                  </div>
                </div>
                <div className="text-right font-mono-tech tabular-nums">
                  <span className="font-bold text-sm text-civic-green">{w.accountability_index}</span>
                  <span className="text-[11px] text-muted ml-1.5">Grade {w.grade}</span>
                </div>
              </button>
            ))}
          </div>
        </Card>

        <Card className="!p-5">
          <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-signal mb-1">
            Lowest Index / Active Backlog
          </div>
          <h3 className="font-display text-xl uppercase mb-3">Priority Watchlist Wards (Click to Inspect)</h3>
          <div className="divide-y divide-ink/10">
            {attentionWards.map((w) => (
              <button
                key={w.ward_no}
                type="button"
                onClick={() => onSelectWard(w.ward_no)}
                className="w-full text-left py-2.5 px-2 -mx-2 rounded-xl hover:bg-ink/[0.04] flex items-center justify-between gap-3 cursor-pointer"
              >
                <div>
                  <div className="font-semibold text-sm text-ink">
                    #{w.ward_no} {w.ward_name}
                  </div>
                  <div className="text-xs text-muted font-mono-tech">
                    {w.corporation} · {w.open_complaints} open / {w.total_complaints} total
                  </div>
                </div>
                <div className="text-right font-mono-tech tabular-nums">
                  <span className="font-bold text-sm text-signal">{w.accountability_index}</span>
                  <span className="text-[11px] text-muted ml-1.5">Grade {w.grade}</span>
                </div>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
