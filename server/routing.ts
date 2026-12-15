import { db, DEPARTMENT_NAMES } from './db.ts';
import { getIndexedWards, getWardByNo, haversineKm, type WardMeta } from './wards.ts';

export interface WorkerTeamMember {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
}

export interface NearestWorkerTeamMatch {
  teamId: string;
  teamName: string;
  departmentId: string;
  wardNo: string;
  wardName: string;
  distanceKm: number;
  isSameWard: boolean;
  members: WorkerTeamMember[];
}

export interface WardAccountabilitySummary extends WardMeta {
  total_complaints: number;
  open_complaints: number;
  resolved_complaints: number;
  reopened_complaints: number;
  team_count: number;
  nearest_team_name: string | null;
  nearest_team_km: number | null;
  avg_resolution_hours: number | null;
  verified_yes_votes: number;
  verified_no_votes: number;
  resolution_rate_pct: number;
  sla_compliance_pct: number;
  citizen_trust_pct: number;
  worker_team_readiness_pct: number;
  accountability_index: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D';
}

interface TeamRow {
  id: string;
  name: string;
  department_id: string;
  ward_no: string;
}

async function getTeamMembersMap(): Promise<Map<string, WorkerTeamMember[]>> {
  const rows = await db
    .prepare(`
      SELECT tm.team_id, u.id, u.full_name, u.email, u.phone
      FROM team_members tm
      JOIN users u ON u.id = tm.user_id
    `)
    .all() as Array<{ team_id: string; id: string; full_name: string; email: string; phone: string | null }>;

  const map = new Map<string, WorkerTeamMember[]>();
  for (const r of rows) {
    const arr = map.get(r.team_id) || [];
    arr.push({ id: r.id, full_name: r.full_name, email: r.email, phone: r.phone });
    map.set(r.team_id, arr);
  }
  return map;
}

export async function findNearestDepartmentWorkerTeam(
  deptId: string,
  lat: number,
  lon: number,
  wardNo?: string | null,
): Promise<NearestWorkerTeamMatch | null> {
  const allTeams = await db.prepare('SELECT id, name, department_id, ward_no FROM teams').all() as unknown as TeamRow[];
  if (!allTeams.length) return null;

  const deptTeams = allTeams.filter((t) => t.department_id === deptId);
  const candidates = deptTeams.length > 0 ? deptTeams : allTeams;
  const membersMap = await getTeamMembersMap();

  const targetWard = wardNo ? String(wardNo).trim() : null;
  if (targetWard) {
    const exact = candidates.find((t) => String(t.ward_no).trim() === targetWard);
    if (exact) {
      const wMeta = getWardByNo(exact.ward_no);
      return {
        teamId: exact.id,
        teamName: exact.name,
        departmentId: exact.department_id,
        wardNo: exact.ward_no,
        wardName: wMeta?.ward_name || `Ward ${exact.ward_no}`,
        distanceKm: 0,
        isSameWard: true,
        members: membersMap.get(exact.id) || [],
      };
    }
  }

  let best: NearestWorkerTeamMatch | null = null;
  let bestDist = Infinity;

  for (const t of candidates) {
    const wMeta = getWardByNo(t.ward_no);
    const dist = wMeta ? haversineKm(lat, lon, wMeta.centroid_lat, wMeta.centroid_lon) : 999;
    if (dist < bestDist) {
      bestDist = dist;
      best = {
        teamId: t.id,
        teamName: t.name,
        departmentId: t.department_id,
        wardNo: t.ward_no,
        wardName: wMeta?.ward_name || `Ward ${t.ward_no}`,
        distanceKm: dist,
        isSameWard: targetWard ? String(t.ward_no).trim() === targetWard : false,
        members: membersMap.get(t.id) || [],
      };
    }
  }

  return best;
}

export async function getNearestWorkerTeamsByDepartment(
  lat: number,
  lon: number,
  wardNo?: string | null,
): Promise<NearestWorkerTeamMatch[]> {
  const depts = Object.keys(DEPARTMENT_NAMES);
  const out: NearestWorkerTeamMatch[] = [];
  for (const d of depts) {
    const match = await findNearestDepartmentWorkerTeam(d, lat, lon, wardNo);
    if (match) out.push(match);
  }
  return out;
}

function gradeFromScore(score: number): 'A+' | 'A' | 'B' | 'C' | 'D' {
  if (score >= 90) return 'A+';
  if (score >= 82) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  return 'D';
}

export async function computeWardAccountabilitySummaries(queryFilter = '') {
  const q = queryFilter.trim().toLowerCase();
  const wards = getIndexedWards();
  const complaints = await db
    .prepare('SELECT ward_no, department_id, status, yes_votes, no_votes, created_at, resolved_at FROM complaints')
    .all() as Array<{
      ward_no: string | null;
      department_id: string | null;
      status: string;
      yes_votes: number;
      no_votes: number;
      created_at: string;
      resolved_at: string | null;
    }>;

  const teams = await db.prepare('SELECT id, name, department_id, ward_no FROM teams').all() as unknown as TeamRow[];
  const teamLocations = teams.map((t) => {
    const meta = getWardByNo(t.ward_no);
    return {
      ...t,
      lat: meta?.centroid_lat ?? 12.9716,
      lon: meta?.centroid_lon ?? 77.5946,
    };
  });

  const statsMap = new Map<
    string,
    {
      total: number;
      open: number;
      resolved: number;
      reopened: number;
      yes: number;
      no: number;
      resHoursSum: number;
      resCount: number;
      teamCount: number;
    }
  >();

  const ensure = (k: string) => {
    let s = statsMap.get(k);
    if (!s) {
      s = { total: 0, open: 0, resolved: 0, reopened: 0, yes: 0, no: 0, resHoursSum: 0, resCount: 0, teamCount: 0 };
      statsMap.set(k, s);
    }
    return s;
  };

  const deptCounts: Record<string, { total: number; resolved: number; open: number; teams: number }> = {};
  for (const d of Object.keys(DEPARTMENT_NAMES)) {
    deptCounts[d] = { total: 0, resolved: 0, open: 0, teams: 0 };
  }

  for (const t of teams) {
    ensure(t.ward_no).teamCount += 1;
    if (deptCounts[t.department_id]) deptCounts[t.department_id].teams += 1;
  }

  for (const c of complaints) {
    const dept = c.department_id && deptCounts[c.department_id] ? c.department_id : 'GBA';
    deptCounts[dept].total += 1;
    if (c.status === 'resolved') deptCounts[dept].resolved += 1;
    else deptCounts[dept].open += 1;

    if (!c.ward_no) continue;
    const s = ensure(c.ward_no);
    s.total += 1;
    if (c.status === 'resolved') {
      s.resolved += 1;
      if (c.resolved_at && c.created_at) {
        const hrs = Math.max(1, (Date.parse(c.resolved_at) - Date.parse(c.created_at)) / 3600000);
        s.resHoursSum += hrs;
        s.resCount += 1;
      }
    } else {
      s.open += 1;
      if (Number(c.no_votes || 0) > 0) {
        s.reopened += 1;
      }
    }
    s.yes += Number(c.yes_votes || 0);
    s.no += Number(c.no_votes || 0);
  }

  const allSummaries: WardAccountabilitySummary[] = wards.map((w) => {
    const m = w.meta;
    const s = statsMap.get(m.ward_no);
    const total = s?.total ?? 0;
    const open = s?.open ?? 0;
    const resolved = s?.resolved ?? 0;
    const reopened = s?.reopened ?? 0;
    const yes = s?.yes ?? 0;
    const no = s?.no ?? 0;
    const teamCount = s?.teamCount ?? 0;
    const avgHrs = s && s.resCount > 0 ? Math.round(s.resHoursSum / s.resCount) : null;

    let nearestTeamName: string | null = null;
    let nearestTeamKm: number | null = null;
    for (const tl of teamLocations) {
      const dist = String(tl.ward_no) === String(m.ward_no) ? 0 : haversineKm(m.centroid_lat, m.centroid_lon, tl.lat, tl.lon);
      if (nearestTeamKm === null || dist < nearestTeamKm) {
        nearestTeamKm = dist;
        nearestTeamName = tl.name;
      }
    }

    const resolutionRatePct = total > 0 ? Math.round((resolved / total) * 100) : 100;
    const slaCompliancePct =
      total === 0
        ? 100
        : Math.max(
            20,
            Math.min(
              100,
              Math.round(((resolved * 100 + (total - open - reopened) * 45) / (total * 100)) * 100) -
                reopened * 10 +
                (avgHrs !== null && avgHrs <= 36 ? 8 : 0),
            ),
          );
    const citizenTrustPct =
      yes + no > 0 ? Math.round((yes / (yes + no)) * 100) : resolved > 0 ? 90 : 86;
    const workerTeamReadinessPct =
      teamCount > 0
        ? 100
        : nearestTeamKm === null
          ? 70
          : nearestTeamKm <= 3
            ? 90
            : nearestTeamKm <= 6
              ? 82
              : nearestTeamKm <= 10
                ? 74
                : 66;

    const accountabilityIndex =
      total > 0
        ? Math.max(
            25,
            Math.min(
              99,
              Math.round(
                resolutionRatePct * 0.35 +
                  slaCompliancePct * 0.25 +
                  citizenTrustPct * 0.25 +
                  workerTeamReadinessPct * 0.15,
              ),
            ),
          )
        : Math.max(75, Math.min(94, Math.round(70 + workerTeamReadinessPct * 0.22)));

    return {
      ...m,
      total_complaints: total,
      open_complaints: open,
      resolved_complaints: resolved,
      reopened_complaints: reopened,
      team_count: teamCount,
      nearest_team_name: nearestTeamName,
      nearest_team_km: nearestTeamKm,
      avg_resolution_hours: avgHrs,
      verified_yes_votes: yes,
      verified_no_votes: no,
      resolution_rate_pct: resolutionRatePct,
      sla_compliance_pct: slaCompliancePct,
      citizen_trust_pct: citizenTrustPct,
      worker_team_readiness_pct: workerTeamReadinessPct,
      accountability_index: accountabilityIndex,
      grade: gradeFromScore(accountabilityIndex),
    };
  });

  // Aggregate 5-Corporation & 369-Ward Grade summary before applying query filter
  const corpOrder = [
    'Bengaluru West',
    'Bengaluru North',
    'Bengaluru South',
    'Bengaluru Central',
    'Bengaluru East',
  ];
  const corpMap = new Map<
    string,
    {
      corporation: string;
      wardCount: number;
      totalComplaints: number;
      openComplaints: number;
      resolvedComplaints: number;
      workerTeams: number;
      indexSum: number;
      population: number;
    }
  >();
  for (const name of corpOrder) {
    corpMap.set(name, {
      corporation: name,
      wardCount: 0,
      totalComplaints: 0,
      openComplaints: 0,
      resolvedComplaints: 0,
      workerTeams: 0,
      indexSum: 0,
      population: 0,
    });
  }

  const gradeCounts: Record<'A+' | 'A' | 'B' | 'C' | 'D', number> = { 'A+': 0, A: 0, B: 0, C: 0, D: 0 };

  for (const w of allSummaries) {
    gradeCounts[w.grade] += 1;
    const cName = corpMap.has(w.corporation) ? w.corporation : 'Bengaluru Central';
    const entry = corpMap.get(cName)!;
    entry.wardCount += 1;
    entry.totalComplaints += w.total_complaints;
    entry.openComplaints += w.open_complaints;
    entry.resolvedComplaints += w.resolved_complaints;
    entry.workerTeams += w.team_count;
    entry.indexSum += w.accountability_index;
    entry.population += Number(w.population || 0);
  }

  const corporations = Array.from(corpMap.values()).map((c) => ({
    ...c,
    avgAccountabilityIndex: c.wardCount > 0 ? Math.round(c.indexSum / c.wardCount) : 85,
  }));

  const cityAvgIndex = allSummaries.length
    ? Math.round(allSummaries.reduce((acc, w) => acc + w.accountability_index, 0) / allSummaries.length)
    : 86;

  const filtered = allSummaries
    .filter(
      (w) =>
        !q ||
        w.ward_name.toLowerCase().includes(q) ||
        w.ward_no === q ||
        w.corporation.toLowerCase().includes(q) ||
        w.zone.toLowerCase().includes(q),
    )
    .sort((a, b) => b.total_complaints - a.total_complaints || Number(a.ward_no) - Number(b.ward_no));

  return {
    wards: filtered,
    citySummary: {
      totalWards: allSummaries.length,
      cityAvgIndex,
      totalWorkerTeams: teams.length,
      corporations,
      gradeDistribution: (['A+', 'A', 'B', 'C', 'D'] as const).map((grade) => ({
        grade,
        count: gradeCounts[grade],
      })),
      departmentBreakdown: Object.entries(DEPARTMENT_NAMES).map(([id, label]) => ({
        departmentId: id,
        label: label.split('—')[0].trim(),
        ...deptCounts[id],
      })),
    },
  };
}

export async function computeWardAnalytics(
  wardNo: string,
  hydrateComplaintFn: (row: Record<string, unknown>, viewerId?: string) => Promise<unknown>,
  viewerId?: string,
) {
  const { wards } = await computeWardAccountabilitySummaries('');
  const ward = wards.find((w) => w.ward_no === String(wardNo).trim());
  if (!ward) return null;

  const rawRows = await db
    .prepare('SELECT * FROM complaints WHERE ward_no = ? ORDER BY created_at DESC')
    .all(ward.ward_no) as Record<string, unknown>[];

  const statusOrder: Array<{ key: string; label: string; color: string }> = [
    { key: 'registered', label: 'Registered', color: '#575246' },
    { key: 'ward_identified', label: 'Ward Match', color: '#357a91' },
    { key: 'department_identified', label: 'Dept Routed', color: '#357a91' },
    { key: 'team_assigned', label: 'Worker Team', color: '#c18a22' },
    { key: 'worker_assigned', label: 'Worker Claimed', color: '#dc713d' },
    { key: 'work_in_progress', label: 'In Progress', color: '#e8290b' },
    { key: 'evidence_submitted', label: 'Evidence Ready', color: '#7c3aed' },
    { key: 'under_review', label: 'QA Review', color: '#7c3aed' },
    { key: 'resolved', label: 'Resolved', color: '#4f8767' },
  ];

  const statusMap = new Map<string, number>();
  for (const st of statusOrder) statusMap.set(st.key, 0);

  const catColors: Record<string, string> = {
    Potholes: '#e8290b',
    Streetlight: '#c18a22',
    Drainage: '#357a91',
    Garbage: '#4f8767',
    'Water Leak': '#2b6cb0',
    'Electric Pole': '#d97706',
    Other: '#575246',
  };
  const catMap = new Map<string, { category: string; dept: string; count: number; resolved: number; open: number; color: string }>();
  const deptMap = new Map<string, { departmentId: string; count: number; resolved: number; open: number }>();
  for (const d of Object.keys(DEPARTMENT_NAMES)) {
    deptMap.set(d, { departmentId: d, count: 0, resolved: 0, open: 0 });
  }

  for (const r of rawRows) {
    const st = String(r.status || 'registered');
    statusMap.set(st, (statusMap.get(st) || 0) + 1);

    const cat = String(r.category || 'Other');
    const dept = String(r.department_id || 'GBA');
    const cEntry = catMap.get(cat) || {
      category: cat,
      dept,
      count: 0,
      resolved: 0,
      open: 0,
      color: catColors[cat] || '#575246',
    };
    cEntry.count += 1;
    if (st === 'resolved') cEntry.resolved += 1;
    else cEntry.open += 1;
    catMap.set(cat, cEntry);

    const dEntry = deptMap.get(dept) || { departmentId: dept, count: 0, resolved: 0, open: 0 };
    dEntry.count += 1;
    if (st === 'resolved') dEntry.resolved += 1;
    else dEntry.open += 1;
    deptMap.set(dept, dEntry);
  }

  // Build 7-day trend buckets ending today
  const now = new Date();
  const trend7d: Array<{ dateKey: string; label: string; filed: number; resolved: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const dateKey = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
    trend7d.push({ dateKey, label, filed: 0, resolved: 0 });
  }
  const trendMap = new Map(trend7d.map((b) => [b.dateKey, b]));
  for (const r of rawRows) {
    const cDay = String(r.created_at || '').slice(0, 10);
    if (trendMap.has(cDay)) trendMap.get(cDay)!.filed += 1;
    if (r.resolved_at) {
      const rDay = String(r.resolved_at).slice(0, 10);
      if (trendMap.has(rDay)) trendMap.get(rDay)!.resolved += 1;
    }
  }

  const nearestWorkerTeams = await getNearestWorkerTeamsByDepartment(ward.centroid_lat, ward.centroid_lon, ward.ward_no);

  return {
    ward,
    statusBreakdown: statusOrder
      .map((s) => ({ ...s, count: statusMap.get(s.key) || 0 }))
      .filter((s) => s.count > 0 || ['team_assigned', 'worker_assigned', 'work_in_progress', 'resolved'].includes(s.key)),
    categoryBreakdown: Array.from(catMap.values()).sort((a, b) => b.count - a.count),
    departmentBreakdown: Array.from(deptMap.values()),
    trend7d,
    nearestWorkerTeams,
    complaints: await Promise.all(rawRows.map((r) => hydrateComplaintFn(r, viewerId))),
  };
}
