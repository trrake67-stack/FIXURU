import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import {
  api,
  subscribeEvents,
  type CityWardsSummary,
  type MapMarkerItem,
  type WardAnalytics,
  type WardSummary,
} from '../lib/api.ts';
import { CivicMap } from '../components/app/CivicMap.tsx';
import { CitywideWardGraphs, WardAnalyticsPanel } from '../components/app/WardAnalyticsPanel.tsx';
import { Card, Page, PageTitle, Spinner, Stat, Tabs } from '../components/app/ui.tsx';

const CORPORATIONS = [
  'All Corporations',
  'Bengaluru West',
  'Bengaluru North',
  'Bengaluru South',
  'Bengaluru Central',
  'Bengaluru East',
];

function tileTint(score: number, hasIssues: boolean): string {
  if (score >= 90) return hasIssues ? 'bg-[#4f8767] text-white border-[#4f8767]' : 'bg-[#4f8767]/20 text-ink border-[#4f8767]/40';
  if (score >= 82) return hasIssues ? 'bg-[#357a91] text-white border-[#357a91]' : 'bg-[#357a91]/18 text-ink border-[#357a91]/35';
  if (score >= 70) return 'bg-[#fbf1d8] text-ink border-[#c18a22]/50';
  return 'bg-[#fde2dd] text-ink border-[#e8290b]/55';
}

export function Wards() {
  const [wards, setWards] = useState<WardSummary[]>([]);
  const [citySummary, setCitySummary] = useState<CityWardsSummary | null>(null);
  const [markers, setMarkers] = useState<MapMarkerItem[]>([]);
  const [view, setView] = useState<'map' | 'analytics' | 'matrix'>('map');

  const [query, setQuery] = useState('');
  const [corpFilter, setCorpFilter] = useState('All Corporations');
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'active' | 'lowest_index' | 'highest_index' | 'ward_no'>('active');

  const [selectedWardNo, setSelectedWardNo] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<WardAnalytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [loading, setLoading] = useState(true);

  const inspectorRef = useRef<HTMLDivElement | null>(null);

  const loadSummary = () => {
    Promise.all([api.getWardsSummary(), api.getMapComplaints()])
      .then(([wRes, mRes]) => {
        setWards(wRes.wards);
        setCitySummary(wRes.citySummary || null);
        setMarkers(mRes.markers);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSummary();
    return subscribeEvents(() => loadSummary());
  }, []);

  useEffect(() => {
    if (!selectedWardNo) {
      setAnalytics(null);
      return;
    }
    let cancelled = false;
    setAnalyticsLoading(true);
    api
      .getWardAnalytics(selectedWardNo)
      .then((res) => {
        if (!cancelled) setAnalytics(res);
      })
      .catch(() => {
        if (!cancelled) setAnalytics(null);
      })
      .finally(() => {
        if (!cancelled) setAnalyticsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedWardNo]);

  const handleSelectWard = (wardNo: string, scroll = true) => {
    setSelectedWardNo(wardNo);
    if (scroll) {
      setTimeout(() => {
        inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const filteredWards = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = wards.filter((w) => {
      if (corpFilter !== 'All Corporations' && w.corporation !== corpFilter) return false;
      if (gradeFilter !== 'ALL' && w.grade !== gradeFilter) return false;
      if (!q) return true;
      return (
        w.ward_name.toLowerCase().includes(q) ||
        w.ward_no === q ||
        w.corporation.toLowerCase().includes(q) ||
        w.zone.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'lowest_index') return a.accountability_index - b.accountability_index || Number(a.ward_no) - Number(b.ward_no);
      if (sortBy === 'highest_index') return b.accountability_index - a.accountability_index || Number(a.ward_no) - Number(b.ward_no);
      if (sortBy === 'ward_no') return Number(a.ward_no) - Number(b.ward_no);
      return b.total_complaints - a.total_complaints || Number(a.ward_no) - Number(b.ward_no);
    });
  }, [wards, query, corpFilter, gradeFilter, sortBy]);

  const wardScores = useMemo(() => {
    const map: Record<string, { score: number; open: number; total: number }> = {};
    for (const w of wards) {
      map[w.ward_no] = {
        score: w.accountability_index,
        open: w.open_complaints,
        total: w.total_complaints,
      };
    }
    return map;
  }, [wards]);

  const topWards = useMemo(
    () =>
      [...wards]
        .sort((a, b) => b.accountability_index - a.accountability_index || b.resolved_complaints - a.resolved_complaints)
        .slice(0, 6),
    [wards],
  );

  const attentionWards = useMemo(
    () =>
      [...wards]
        .sort((a, b) => a.accountability_index - b.accountability_index || b.open_complaints - a.open_complaints)
        .slice(0, 6),
    [wards],
  );

  const selectedWard = wards.find((w) => w.ward_no === selectedWardNo) || null;
  const totalOpen = wards.reduce((acc, w) => acc + w.open_complaints, 0);
  const totalResolved = wards.reduce((acc, w) => acc + w.resolved_complaints, 0);

  return (
    <Page>
      <PageTitle
        eyebrow="GBA · Greater Bengaluru 369-Ward Accountability Grid"
        title="369 Wards Maps & Analytics"
        subtitle="Click any of the 369 Greater Bengaluru Authority wards on the map, citywide charts, or full 369-ward matrix to inspect its Accountability Index, graphs, metrics, and auto-assigned Worker Teams."
        action={
          <Link to="/report" className="btn-primary whitespace-nowrap shrink-0">
            Pin Issue On Map
          </Link>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="Mapped Wards" value={wards.length || 369} hint="5 GBA Corporations" />
        <Stat
          label="City Accountability"
          value={citySummary ? `${citySummary.cityAvgIndex}/100` : '—'}
          hint="Mean 369-Ward Index"
        />
        <Stat label="Open / Resolved" value={`${totalOpen} / ${totalResolved}`} hint={`${markers.length} total pins`} />
        <Stat
          label="Worker Teams"
          value={citySummary?.totalWorkerTeams ?? 0}
          hint="Auto-routed on filing"
        />
      </div>

      {/* Switch between 3 different ways to explore all 369 wards */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <Tabs
          value={view}
          onChange={setView}
          items={[
            { id: 'map', label: 'Map & Ward Inspector' },
            { id: 'analytics', label: 'Citywide 369-Ward Graphs' },
            { id: 'matrix', label: 'All 369 Wards Matrix', count: wards.length || 369 },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={corpFilter}
            onChange={(e) => setCorpFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white border border-ink/15 text-xs font-mono-tech"
          >
            {CORPORATIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white border border-ink/15 text-xs font-mono-tech"
          >
            <option value="ALL">All Grades</option>
            <option value="A+">Grade A+ (90+)</option>
            <option value="A">Grade A (82–89)</option>
            <option value="B">Grade B (70–81)</option>
            <option value="C">Grade C (55–69)</option>
            <option value="D">Grade D (&lt;55)</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-3 py-2 rounded-xl bg-white border border-ink/15 text-xs font-mono-tech"
          >
            <option value="active">Sort: Most Active</option>
            <option value="lowest_index">Sort: Lowest Index</option>
            <option value="highest_index">Sort: Highest Index</option>
            <option value="ward_no">Sort: Ward # (1–369)</option>
          </select>
        </div>
      </div>

      {view === 'map' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
          <div className="lg:col-span-7 space-y-3">
            <Card className="!p-4">
              <CivicMap
                markers={selectedWardNo ? markers.filter((m) => m.ward_no === selectedWardNo) : markers}
                showWards
                wardScores={wardScores}
                highlightWardNo={selectedWardNo}
                center={
                  selectedWard?.center
                    ? { lat: selectedWard.center[0], lng: selectedWard.center[1] }
                    : undefined
                }
                zoom={selectedWard ? 13.5 : 11.4}
                onWardClick={(wardNo) =>
                  handleSelectWard(wardNo, true)
                }
                heightClass="h-[520px]"
              />
            </Card>
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-mono-tech text-muted">
              <span>Polygon shade shows Accountability Index: Green (A+) · Teal (A) · Amber (B) · Red (C/D)</span>
              <span>Click any of the 369 boundaries to open graphs & Worker Teams</span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <Card className="!p-5 h-full flex flex-col">
              <div className="relative mb-3">
                <Search className="w-4 h-4 text-muted absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search 369 wards by name, #, or corporation..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-ink/15 text-sm"
                />
              </div>
              <div className="text-[11px] font-mono-tech text-muted mb-2 flex items-center justify-between tabular-nums">
                <span>Showing {filteredWards.length} of {wards.length || 369} wards</span>
                {selectedWardNo && (
                  <button
                    type="button"
                    onClick={() => setSelectedWardNo(null)}
                    className="underline text-signal cursor-pointer"
                  >
                    Clear Ward #{selectedWardNo}
                  </button>
                )}
              </div>

              {loading ? (
                <Spinner label="Indexing 369 Bengaluru wards..." />
              ) : (
                <div className="overflow-y-auto max-h-[470px] divide-y divide-ink/10 pr-1">
                  {filteredWards.map((w) => {
                    const active = w.ward_no === selectedWardNo;
                    return (
                      <button
                        key={w.ward_no}
                        type="button"
                        onClick={() => handleSelectWard(w.ward_no, true)}
                        className={`w-full text-left py-3 px-3 rounded-xl transition flex items-center justify-between gap-3 cursor-pointer ${
                          active ? 'bg-signal/10 ring-1 ring-signal/40' : 'hover:bg-ink/5'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-ink truncate">
                            #{w.ward_no} {w.ward_name}
                          </div>
                          <div className="font-mono-tech text-[10px] uppercase text-muted mt-0.5 truncate">
                            {w.corporation} · {w.team_count} Worker Teams
                          </div>
                        </div>
                        <div className="text-right font-mono-tech text-xs shrink-0 tabular-nums">
                          <span className="font-bold text-ink">
                            Idx {w.accountability_index} ({w.grade})
                          </span>
                          <span className="block text-[10px] text-muted">
                            {w.open_complaints} open / {w.total_complaints} total
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {view === 'analytics' && citySummary && (
        <div className="mb-6">
          <CitywideWardGraphs
            citySummary={citySummary}
            topWards={topWards}
            attentionWards={attentionWards}
            onSelectWard={(wardNo) => handleSelectWard(wardNo, true)}
          />
        </div>
      )}

      {view === 'matrix' && (
        <Card className="!p-5 mb-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-signal">
                Complete 369-Ward Visual Matrix
              </div>
              <h3 className="font-display text-2xl uppercase mt-0.5">
                All {filteredWards.length} Wards Ranked & Color-Indexed
              </h3>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-muted absolute left-3.5 top-3" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter matrix by ward or #..."
                className="w-full pl-10 pr-3 py-2 rounded-xl bg-white border border-ink/15 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-12 gap-2">
            {filteredWards.map((w) => {
              const active = w.ward_no === selectedWardNo;
              return (
                <button
                  key={w.ward_no}
                  type="button"
                  onClick={() => handleSelectWard(w.ward_no, true)}
                  title={`Ward #${w.ward_no} ${w.ward_name} (${w.corporation}) — Accountability Index ${w.accountability_index}/100 (Grade ${w.grade})`}
                  className={`p-2 rounded-xl border text-left transition cursor-pointer ${tileTint(
                    w.accountability_index,
                    w.total_complaints > 0,
                  )} ${active ? 'ring-2 ring-ink scale-[1.03]' : 'hover:opacity-90'}`}
                >
                  <div className="flex items-center justify-between font-mono-tech text-[10px] tabular-nums">
                    <span className="font-bold">#{w.ward_no}</span>
                    <span>{w.accountability_index}</span>
                  </div>
                  <div className="text-[11px] font-medium truncate mt-0.5">{w.ward_name}</div>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {/* Selected Ward Accountability Index, Graphs, Metrics & Worker Teams Dossier */}
      <div ref={inspectorRef} className="scroll-mt-24">
        {selectedWardNo ? (
          <WardAnalyticsPanel
            analytics={analytics}
            loading={analyticsLoading}
            onClear={() => setSelectedWardNo(null)}
          />
        ) : (
          <Card className="!p-6 text-center">
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-signal">
              Interactive Ward Inspector Ready
            </div>
            <h3 className="font-display text-2xl uppercase mt-1">
              Click Any of the 369 Wards Above to Inspect Its Accountability Index & Graphs
            </h3>
            <p className="text-xs text-muted mt-1.5 max-w-xl mx-auto">
              Select a ward polygon on Google Maps, a row in the directory, or any tile in the 369-Ward Matrix to view
              its 0–100 Accountability Index, 7-day trend graph, pipeline breakdown, and nearest department Worker Teams.
            </p>
          </Card>
        )}
      </div>
    </Page>
  );
}
