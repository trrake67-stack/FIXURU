import crypto from 'crypto';
import { db, DEPARTMENT_NAMES } from './db.ts';
import { findNearestDepartmentWorkerTeam } from './routing.ts';
import { lookupWardByCoords } from './wards.ts';

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}

export async function ensureComprehensiveSampleData() {
  const nowIso = new Date().toISOString();

  // Always ensure direct-login primary Citizen & Worker accounts exist with phone numbers
  const directUsers = [
    {
      id: 'usr-cit-trishakk21',
      role: 'citizen',
      full_name: 'Trisha',
      email: 'trishakk21@gmail.com',
      phone: '+91 72046 36282',
      department_id: null,
      ward_no: null,
      created_at: hoursAgo(240),
    },
    {
      id: 'usr-wrk-trisha15',
      role: 'worker',
      full_name: 'Trisha Field',
      email: 'trisha15adventurousgirl@gmail.com',
      phone: '+91 63643 11717',
      department_id: 'GBA',
      ward_no: '293',
      created_at: hoursAgo(240),
    },
  ];

  for (const u of directUsers) {
    const existing = await db.prepare('SELECT id, phone FROM users WHERE email = ?').get(u.email) as
      | { id: string; phone: string | null }
      | undefined;
    if (!existing) {
      await db.prepare(`
        INSERT INTO users (id, role, full_name, email, phone, department_id, ward_no, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(u.id, u.role, u.full_name, u.email, u.phone, u.department_id, u.ward_no, u.created_at);
    } else if (!existing.phone) {
      await db.prepare('UPDATE users SET phone = ? WHERE id = ?').run(u.phone, existing.id);
    }
  }

  // Upgrade any legacy team name to explicitly say Worker Team
  await db.prepare("UPDATE teams SET name = REPLACE(name, 'Field Team', 'Worker Team') WHERE name LIKE '%Field Team%'").run();
  await db.prepare("UPDATE teams SET name = REPLACE(name, 'Clean Crew', 'Worker Team') WHERE name LIKE '%Clean Crew%'").run();
  await db.prepare("UPDATE teams SET name = 'GBA Worker Team · Ward 293 (Indiranagar)' WHERE id = 'team-gba-293-direct'").run();
  await db.prepare("UPDATE teams SET name = name || ' Worker Team' WHERE name NOT LIKE '%Worker Team%'").run();
  await db.prepare(`
    UPDATE complaints
    SET assigned_team_name = COALESCE(
      (SELECT name FROM teams WHERE teams.id = complaints.assigned_team_id),
      REPLACE(REPLACE(assigned_team_name, 'Field Team', 'Worker Team'), 'Clean Crew', 'Worker Team')
    )
    WHERE assigned_team_id IS NOT NULL OR assigned_team_name IS NOT NULL
  `).run();

  // Skip v3 sample migration if already applied
  if (await db.prepare('SELECT value FROM meta_flags WHERE key = ?').get('sample_seed_v3')) {
    return;
  }

  // Resolve real 369-ward matches from Bengaluru coordinates
  const wIndiranagar100ft = lookupWardByCoords(12.9784, 77.6408);
  const wKoramangala = lookupWardByCoords(12.9304, 77.6285);
  const wMichaelpalya = lookupWardByCoords(12.9728, 77.6481);
  const wDomlur = lookupWardByCoords(12.9637, 77.6362);
  const wMalleswaram = lookupWardByCoords(13.0012, 77.5715);
  const wHal2nd = lookupWardByCoords(12.9708, 77.6416);
  const wChurchSt = lookupWardByCoords(12.9746, 77.6054);
  const wWhitefield = lookupWardByCoords(12.9698, 77.7499);
  const wHoysala = lookupWardByCoords(12.9794, 77.6345);
  const wJayanagar = lookupWardByCoords(12.9279, 77.5838);
  const wBayappanahalli = lookupWardByCoords(12.9901, 77.6302);
  const wLalbagh = lookupWardByCoords(12.9522, 77.5906);
  const wYelahanka = lookupWardByCoords(13.1007, 77.5963);
  const wMarathahalli = lookupWardByCoords(12.9592, 77.6974);
  const wRajajinagar = lookupWardByCoords(12.9982, 77.553);
  const wHsrLayout = lookupWardByCoords(12.9116, 77.6389);
  const wResidency = lookupWardByCoords(12.9675, 77.6041);

  const citizenTrishaRow = await db.prepare('SELECT id, full_name, email, phone FROM users WHERE email = ?').get('trishakk21@gmail.com') as {
    id: string;
    full_name: string;
    email: string;
    phone: string;
  };
  const workerTrishaRow = await db.prepare('SELECT id, full_name, email, phone FROM users WHERE email = ?').get('trisha15adventurousgirl@gmail.com') as {
    id: string;
    full_name: string;
    email: string;
    phone: string;
  };

  // Sample additional citizens & multi-department workers across all 5 Bengaluru Corporations
  const sampleUsers = [
    { id: 'usr-cit-karthik', role: 'citizen', full_name: 'Karthik Hegde', email: 'karthik.hegde.blr@gmail.com', phone: '+91 99001 48231', dept: null, ward: null },
    { id: 'usr-cit-meera', role: 'citizen', full_name: 'Meera Nair', email: 'meera.nair.blr@gmail.com', phone: '+91 97412 63085', dept: null, ward: null },
    { id: 'usr-cit-rohan', role: 'citizen', full_name: 'Rohan Deshmukh', email: 'rohan.deshmukh.blr@gmail.com', phone: '+91 98451 70294', dept: null, ward: null },
    { id: 'usr-cit-sneha', role: 'citizen', full_name: 'Sneha Kulkarni', email: 'sneha.kulkarni.blr@gmail.com', phone: '+91 96112 34890', dept: null, ward: null },
    { id: 'usr-wrk-deepak', role: 'worker', full_name: 'Deepak Gowda', email: 'deepak.bescom.field@gmail.com', phone: '+91 98455 33920', dept: 'BESCOM', ward: wDomlur?.ward_no || '272' },
    { id: 'usr-wrk-kavitha', role: 'worker', full_name: 'Kavitha S', email: 'kavitha.bwssb.field@gmail.com', phone: '+91 99801 19452', dept: 'BWSSB', ward: wChurchSt?.ward_no || '275' },
    { id: 'usr-wrk-suresh', role: 'worker', full_name: 'Suresh Babu', email: 'suresh.bswml.field@gmail.com', phone: '+91 97390 88214', dept: 'BSWML', ward: wHal2nd?.ward_no || '293' },
    { id: 'usr-wrk-manoj', role: 'worker', full_name: 'Manoj Shetty', email: 'manoj.gba.ward266@gmail.com', phone: '+91 98860 54118', dept: 'GBA', ward: wLalbagh?.ward_no || '266' },
    { id: 'usr-wrk-arjun', role: 'worker', full_name: 'Arjun Prasad', email: 'arjun.bescom.west@gmail.com', phone: '+91 99450 61208', dept: 'BESCOM', ward: wRajajinagar?.ward_no || '1' },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (id, role, full_name, email, phone, department_id, ward_no, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
  `);
  for (const u of sampleUsers) {
    await insertUser.run(u.id, u.role, u.full_name, u.email, u.phone, u.dept, u.ward, hoursAgo(200));
  }

  // Cleanly refresh seeded sample teams & sample complaints while preserving real user records (like FXR-85646)
  await db.prepare("DELETE FROM complaint_history WHERE complaint_id LIKE 'cmp-tc-%'").run();
  await db.prepare("DELETE FROM complaint_votes WHERE complaint_id LIKE 'cmp-tc-%'").run();
  await db.prepare("DELETE FROM complaints WHERE id LIKE 'cmp-tc-%'").run();
  await db.prepare("DELETE FROM notifications WHERE id LIKE 'ntf-seed-%'").run();
  await db.prepare("DELETE FROM team_members WHERE team_id LIKE 'team-seed-%'").run();
  await db.prepare("DELETE FROM teams WHERE id LIKE 'team-seed-%'").run();

  // 13 Multi-Corporation Department Worker Teams across GBA, BESCOM, BWSSB, BSWML
  const teams = [
    { id: 'team-seed-gba-indiranagar', name: `GBA Worker Team · Ward ${wHal2nd?.ward_no || '293'} (Indiranagar)`, dept: 'GBA', ward: wHal2nd?.ward_no || '293', members: [workerTrishaRow.id] },
    { id: 'team-seed-gba-hoysala', name: `GBA Worker Team · Ward ${wHoysala?.ward_no || '46'} (Hoysala Nagara)`, dept: 'GBA', ward: wHoysala?.ward_no || '46', members: [workerTrishaRow.id] },
    { id: 'team-seed-gba-hombegowda', name: `GBA Worker Team · Ward ${wLalbagh?.ward_no || '266'} (Hombegowda)`, dept: 'GBA', ward: wLalbagh?.ward_no || '266', members: ['usr-wrk-manoj'] },
    { id: 'team-seed-gba-yelahanka', name: `GBA Worker Team · Ward ${wYelahanka?.ward_no || '1'} (Yelahanka North)`, dept: 'GBA', ward: wYelahanka?.ward_no || '1', members: ['usr-wrk-manoj'] },
    { id: 'team-seed-gba-whitefield', name: `GBA Worker Team · Ward ${wWhitefield?.ward_no || '196'} (Whitefield East)`, dept: 'GBA', ward: wWhitefield?.ward_no || '196', members: [workerTrishaRow.id] },
    { id: 'team-seed-bescom-domlur', name: `BESCOM Worker Team · Ward ${wDomlur?.ward_no || '272'} (Domluru)`, dept: 'BESCOM', ward: wDomlur?.ward_no || '272', members: ['usr-wrk-deepak'] },
    { id: 'team-seed-bescom-malleswaram', name: `BESCOM Worker Team · Ward ${wMalleswaram?.ward_no || '281'} (Malleswaram)`, dept: 'BESCOM', ward: wMalleswaram?.ward_no || '281', members: ['usr-wrk-deepak'] },
    { id: 'team-seed-bescom-jayanagar', name: `BESCOM Worker Team · Ward ${wJayanagar?.ward_no || '19'} (Tilak Nagara)`, dept: 'BESCOM', ward: wJayanagar?.ward_no || '19', members: ['usr-wrk-deepak'] },
    { id: 'team-seed-bescom-west', name: `BESCOM Worker Team · Ward ${wRajajinagar?.ward_no || '1'} (Rajajinagar West)`, dept: 'BESCOM', ward: wRajajinagar?.ward_no || '1', members: ['usr-wrk-arjun'] },
    { id: 'team-seed-bwssb-ashokanagar', name: `BWSSB Worker Team · Ward ${wChurchSt?.ward_no || '275'} (Ashokanagar)`, dept: 'BWSSB', ward: wChurchSt?.ward_no || '275', members: ['usr-wrk-kavitha'] },
    { id: 'team-seed-bwssb-coxtown', name: `BWSSB Worker Team · Ward ${wBayappanahalli?.ward_no || '161'} (Cox Town)`, dept: 'BWSSB', ward: wBayappanahalli?.ward_no || '161', members: ['usr-wrk-kavitha'] },
    { id: 'team-seed-bwssb-east', name: `BWSSB Worker Team · Ward ${wMarathahalli?.ward_no || '196'} (Marathahalli East)`, dept: 'BWSSB', ward: wMarathahalli?.ward_no || '196', members: ['usr-wrk-kavitha'] },
    { id: 'team-seed-bswml-indiranagar', name: `BSWML Worker Team · Ward ${wHal2nd?.ward_no || '293'} (Indiranagar)`, dept: 'BSWML', ward: wHal2nd?.ward_no || '293', members: ['usr-wrk-suresh'] },
  ];

  const insertTeam = db.prepare('INSERT INTO teams (id, name, department_id, ward_no, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING');
  const insertMember = db.prepare('INSERT INTO team_members (team_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING');
  for (const t of teams) {
    await insertTeam.run(t.id, t.name, t.dept, t.ward, hoursAgo(190));
    for (const m of t.members) {
      await insertMember.run(t.id, m);
    }
  }

  // Also ensure any existing user-filed complaints without an assigned Worker Team get auto-routed cleanly
  const unassignedReal = await db
    .prepare("SELECT id, department_id, latitude, longitude, ward_no, status FROM complaints WHERE assigned_team_id IS NULL AND id NOT LIKE 'cmp-tc-%'")
    .all() as Array<{ id: string; department_id: string | null; latitude: number; longitude: number; ward_no: string | null; status: string }>;
  for (const rc of unassignedReal) {
    const match = await findNearestDepartmentWorkerTeam(rc.department_id || 'GBA', rc.latitude, rc.longitude, rc.ward_no);
    if (match) {
      const nextStatus = ['registered', 'ward_identified', 'department_identified'].includes(rc.status) ? 'team_assigned' : rc.status;
      await db.prepare('UPDATE complaints SET assigned_team_id = ?, assigned_team_name = ?, status = ? WHERE id = ?').run(
        match.teamId,
        match.teamName,
        nextStatus,
        rc.id,
      );
      const distLabel = match.isSameWard ? '0.0 km (same ward)' : `${match.distanceKm.toFixed(1)} km from complaint pin`;
      await db.prepare(`
        INSERT INTO complaint_history (id, complaint_id, actor_name, actor_role, status, note, photo_data_url, created_at)
        VALUES (?, ?, 'Fixuru Routing Engine', 'system', 'team_assigned', ?, NULL, ?)
      `).run(
        `h-auto-${crypto.randomUUID().slice(0, 8)}`,
        rc.id,
        `Auto-assigned to nearest ${match.departmentId} Worker Team: ${match.teamName} (${distLabel}).`,
        nowIso,
      );
    }
  }

  interface SeedComplaint {
    id: string;
    ref: string;
    cit: { id: string; full_name: string; email: string; phone: string };
    category: string;
    title: string;
    description: string;
    address: string;
    lat: number;
    lon: number;
    wardNo: string | null;
    wardName: string | null;
    status: string;
    dept: string;
    teamId: string | null;
    teamName: string | null;
    workerId: string | null;
    workerName: string | null;
    photo: string | null;
    completionPhoto: string | null;
    completionNote: string | null;
    aiReason: string | null;
    aiConfidence: number | null;
    yesVotes: number;
    noVotes: number;
    createdH: number;
    updatedH: number;
    resolvedH: number | null;
    history: Array<{ actor: string; role: string; status: string; note: string; photo: string | null; hAgo: number }>;
  }

  const citKarthik = { id: 'usr-cit-karthik', full_name: 'Karthik Hegde', email: 'karthik.hegde.blr@gmail.com', phone: '+91 99001 48231' };
  const citMeera = { id: 'usr-cit-meera', full_name: 'Meera Nair', email: 'meera.nair.blr@gmail.com', phone: '+91 97412 63085' };
  const citRohan = { id: 'usr-cit-rohan', full_name: 'Rohan Deshmukh', email: 'rohan.deshmukh.blr@gmail.com', phone: '+91 98451 70294' };
  const citSneha = { id: 'usr-cit-sneha', full_name: 'Sneha Kulkarni', email: 'sneha.kulkarni.blr@gmail.com', phone: '+91 96112 34890' };

  const IMG_POTHOLE = '/src/assets/images/sample_pothole_road_1797252541124.jpg';
  const IMG_REPAIRED = '/src/assets/images/sample_repaired_road_1797252541940.jpg';
  const IMG_STREETLIGHT = '/src/assets/images/sample_streetlight_repair_1797252540059.jpg';
  const IMG_DRAINAGE = '/src/assets/images/sample_drainage_clean_1797252542564.jpg';
  const IMG_GARBAGE = '/src/assets/images/sample_garbage_cleanup_1797252544452.jpg';

  // Compute nearest Worker Team matches for adjacent-ward auto-routing demonstrations
  const nearBwssbKora = await findNearestDepartmentWorkerTeam('BWSSB', 12.9304, 77.6285, wKoramangala?.ward_no);
  const nearBswmlMich = await findNearestDepartmentWorkerTeam('BSWML', 12.9728, 77.6481, wMichaelpalya?.ward_no);
  const nearGbaHsr = await findNearestDepartmentWorkerTeam('GBA', 12.9116, 77.6389, wHsrLayout?.ward_no);

  const cases: SeedComplaint[] = [
    // TC-01: Immediate Auto-Assignment on Registration -> Same-Ward Worker Team (0.0 km)
    {
      id: 'cmp-tc-01',
      ref: 'FXR-41001',
      cit: citizenTrishaRow,
      category: 'Potholes',
      title: 'Deep water-filled pothole near Indiranagar 100ft Rd',
      description: 'Large asphalt crater near CMH Road signal junction causing severe two-wheeler skids during evening traffic.',
      address: '100 Feet Road, CMH Junction, Indiranagar, Bengaluru',
      lat: 12.9784,
      lon: 77.6408,
      wardNo: wIndiranagar100ft?.ward_no || '46',
      wardName: wIndiranagar100ft?.ward_name || 'Hoysala Nagara Central',
      status: 'team_assigned',
      dept: 'GBA',
      teamId: 'team-seed-gba-hoysala',
      teamName: `GBA Worker Team · Ward ${wHoysala?.ward_no || '46'} (Hoysala Nagara)`,
      workerId: null,
      workerName: null,
      photo: IMG_POTHOLE,
      completionPhoto: null,
      completionNote: null,
      aiReason: 'Asphalt road surface fracture with standing water visible in street view.',
      aiConfidence: 0.96,
      yesVotes: 0,
      noVotes: 0,
      createdH: 2,
      updatedH: 2,
      resolvedH: null,
      history: [
        { actor: citizenTrishaRow.full_name, role: 'citizen', status: 'registered', note: 'Submitted street hazard photo with GPS coordinates.', photo: IMG_POTHOLE, hAgo: 2 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'ward_identified', note: `Matched to Ward ${wIndiranagar100ft?.ward_no || '46'} (${wIndiranagar100ft?.ward_name || 'Hoysala Nagara Central'}).`, photo: null, hAgo: 2 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'department_identified', note: 'Auto-routed to GBA.', photo: null, hAgo: 2 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to same-ward GBA Worker Team: GBA Worker Team · Ward ${wHoysala?.ward_no || '46'} (Hoysala Nagara) (0.0 km).`, photo: null, hAgo: 2 },
      ],
    },
    // TC-02: Auto-Assigned to Nearest Adjacent-Ward BWSSB Worker Team (Koramangala -> nearest BWSSB team)
    {
      id: 'cmp-tc-02',
      ref: 'FXR-41002',
      cit: citKarthik,
      category: 'Water Leak',
      title: 'Treated water pipeline leak near Koramangala BDA Complex',
      description: 'Continuous clean-water seepage eroding kerbstone outside 80 Feet Road bus shelter.',
      address: '80 Feet Road, Koramangala 3rd Block, Bengaluru',
      lat: 12.9304,
      lon: 77.6285,
      wardNo: wKoramangala?.ward_no || '135',
      wardName: wKoramangala?.ward_name || 'Kormangala East',
      status: 'team_assigned',
      dept: 'BWSSB',
      teamId: nearBwssbKora?.teamId || 'team-seed-bwssb-ashokanagar',
      teamName: nearBwssbKora?.teamName || `BWSSB Worker Team · Ward ${wChurchSt?.ward_no || '275'} (Ashokanagar)`,
      workerId: null,
      workerName: null,
      photo: IMG_DRAINAGE,
      completionPhoto: null,
      completionNote: null,
      aiReason: 'Roadside curb water seepage near utility valve box.',
      aiConfidence: 0.89,
      yesVotes: 0,
      noVotes: 0,
      createdH: 5,
      updatedH: 4.9,
      resolvedH: null,
      history: [
        { actor: citKarthik.full_name, role: 'citizen', status: 'registered', note: 'Submitted water main leak report.', photo: IMG_DRAINAGE, hAgo: 5 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'ward_identified', note: `Matched to Ward ${wKoramangala?.ward_no || '135'} (${wKoramangala?.ward_name || 'Kormangala East'}).`, photo: null, hAgo: 5 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'department_identified', note: 'Auto-routed to BWSSB.', photo: null, hAgo: 4.95 },
        {
          actor: 'Fixuru Routing Engine',
          role: 'system',
          status: 'team_assigned',
          note: `Auto-assigned to nearest BWSSB Worker Team: ${nearBwssbKora?.teamName || 'BWSSB Worker Team'} (${nearBwssbKora ? nearBwssbKora.distanceKm.toFixed(1) : '4.5'} km from complaint pin).`,
          photo: null,
          hAgo: 4.9,
        },
      ],
    },
    // TC-03: Auto-Assigned Nearest BSWML Worker Team on Registration (Michaelpalya -> Indiranagar BSWML)
    {
      id: 'cmp-tc-03',
      ref: 'FXR-35375',
      cit: citMeera,
      category: 'Garbage',
      title: 'Garbage dumped on street side at Michaelpalya',
      description: 'Uncollected mixed domestic waste piles blocking pedestrian footpath near 1st Main corner.',
      address: '1st Main Road, Michaelpalya, Old Thippasandra, Bengaluru',
      lat: 12.9728,
      lon: 77.6481,
      wardNo: wMichaelpalya?.ward_no || '293',
      wardName: wMichaelpalya?.ward_name || 'Indiranagar',
      status: 'team_assigned',
      dept: 'BSWML',
      teamId: nearBswmlMich?.teamId || 'team-seed-bswml-indiranagar',
      teamName: nearBswmlMich?.teamName || `BSWML Worker Team · Ward ${wHal2nd?.ward_no || '293'} (Indiranagar)`,
      workerId: null,
      workerName: null,
      photo: IMG_GARBAGE,
      completionPhoto: null,
      completionNote: null,
      aiReason: 'Roadside domestic waste accumulation requiring sanitation sweep.',
      aiConfidence: 0.93,
      yesVotes: 0,
      noVotes: 0,
      createdH: 8,
      updatedH: 7.9,
      resolvedH: null,
      history: [
        { actor: citMeera.full_name, role: 'citizen', status: 'registered', note: 'Uploaded garbage black-spot photo.', photo: IMG_GARBAGE, hAgo: 8 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'ward_identified', note: `Matched to Ward ${wMichaelpalya?.ward_no || '293'} (${wMichaelpalya?.ward_name || 'Indiranagar'}).`, photo: null, hAgo: 8 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'department_identified', note: 'Auto-routed to BSWML solid waste management queue.', photo: null, hAgo: 7.95 },
        {
          actor: 'Fixuru Routing Engine',
          role: 'system',
          status: 'team_assigned',
          note: `Auto-assigned to nearest BSWML Worker Team: ${nearBswmlMich?.teamName || 'BSWML Worker Team'} (${nearBswmlMich?.isSameWard ? '0.0 km (same ward)' : `${nearBswmlMich?.distanceKm.toFixed(1)} km`}).`,
          photo: null,
          hAgo: 7.9,
        },
      ],
    },
    // TC-04: BESCOM Streetlight Outage auto-assigned to same-ward BESCOM Worker Team
    {
      id: 'cmp-tc-04',
      ref: 'FXR-23702',
      cit: citizenTrishaRow,
      category: 'Streetlight',
      title: 'Streetlight out near Domlur park entrance',
      description: 'Two consecutive LED streetlamp poles are unlit along Domlur Layout 2nd Cross park stretch.',
      address: 'Domlur Layout 2nd Cross, Domlur, Bengaluru',
      lat: 12.9637,
      lon: 77.6362,
      wardNo: wDomlur?.ward_no || '272',
      wardName: wDomlur?.ward_name || 'Domluru',
      status: 'team_assigned',
      dept: 'BESCOM',
      teamId: 'team-seed-bescom-domlur',
      teamName: `BESCOM Worker Team · Ward ${wDomlur?.ward_no || '272'} (Domluru)`,
      workerId: null,
      workerName: null,
      photo: IMG_STREETLIGHT,
      completionPhoto: null,
      completionNote: null,
      aiReason: 'Municipal overhead luminaire fixture outage.',
      aiConfidence: 0.91,
      yesVotes: 0,
      noVotes: 0,
      createdH: 14,
      updatedH: 13.9,
      resolvedH: null,
      history: [
        { actor: citizenTrishaRow.full_name, role: 'citizen', status: 'registered', note: 'Reported dark streetlamp stretch after dusk.', photo: IMG_STREETLIGHT, hAgo: 14 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'ward_identified', note: `Matched to Ward ${wDomlur?.ward_no || '272'} (${wDomlur?.ward_name || 'Domluru'}).`, photo: null, hAgo: 14 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'department_identified', note: 'Auto-routed to BESCOM.', photo: null, hAgo: 13.95 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to same-ward BESCOM Worker Team · Ward ${wDomlur?.ward_no || '272'} (0.0 km).`, photo: null, hAgo: 13.9 },
      ],
    },
    // TC-05: Worker Claimed inside Worker Team — BESCOM Electric Pole Hazard (Deepak)
    {
      id: 'cmp-tc-05',
      ref: 'FXR-41005',
      cit: citKarthik,
      category: 'Electric Pole',
      title: 'Open feeder pillar door on Malleswaram 8th Cross',
      description: 'Low-voltage distribution pillar door missing latch with exposed busbar near school crossing.',
      address: '8th Cross Road, Malleswaram, Bengaluru',
      lat: 13.0012,
      lon: 77.5715,
      wardNo: wMalleswaram?.ward_no || '281',
      wardName: wMalleswaram?.ward_name || 'Dattatreya Ward',
      status: 'worker_assigned',
      dept: 'BESCOM',
      teamId: 'team-seed-bescom-malleswaram',
      teamName: `BESCOM Worker Team · Ward ${wMalleswaram?.ward_no || '281'} (Malleswaram)`,
      workerId: 'usr-wrk-deepak',
      workerName: 'Deepak Gowda',
      photo: IMG_STREETLIGHT,
      completionPhoto: null,
      completionNote: null,
      aiReason: 'Utility pole / electrical enclosure safety hazard.',
      aiConfidence: 0.88,
      yesVotes: 0,
      noVotes: 0,
      createdH: 18,
      updatedH: 16,
      resolvedH: null,
      history: [
        { actor: citKarthik.full_name, role: 'citizen', status: 'registered', note: 'Flagged urgent open electrical feeder box.', photo: IMG_STREETLIGHT, hAgo: 18 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to nearest BESCOM Worker Team: BESCOM Worker Team · Ward ${wMalleswaram?.ward_no || '281'} (0.0 km).`, photo: null, hAgo: 17.9 },
        { actor: 'Deepak Gowda', role: 'worker', status: 'worker_assigned', note: 'Claimed safety isolation task within Worker Team; carrying replacement lock door.', photo: null, hAgo: 16 },
      ],
    },
    // TC-06: Active Task claimed by Trisha Field inside GBA Worker Team
    {
      id: 'cmp-tc-06',
      ref: 'FXR-41006',
      cit: citRohan,
      category: 'Potholes',
      title: 'Sunken trench patch along 12th Main Indiranagar',
      description: 'Utility cut left unpaved across carriage lane outside ESI Hospital back gate.',
      address: '12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru',
      lat: 12.9718,
      lon: 77.6412,
      wardNo: wHal2nd?.ward_no || '293',
      wardName: wHal2nd?.ward_name || 'Indiranagar',
      status: 'worker_assigned',
      dept: 'GBA',
      teamId: 'team-seed-gba-indiranagar',
      teamName: `GBA Worker Team · Ward ${wHal2nd?.ward_no || '293'} (Indiranagar)`,
      workerId: workerTrishaRow.id,
      workerName: workerTrishaRow.full_name,
      photo: IMG_POTHOLE,
      completionPhoto: null,
      completionNote: null,
      aiReason: 'Unpaved road trench settlement across vehicular lane.',
      aiConfidence: 0.94,
      yesVotes: 0,
      noVotes: 0,
      createdH: 20,
      updatedH: 17,
      resolvedH: null,
      history: [
        { actor: citRohan.full_name, role: 'citizen', status: 'registered', note: 'Reported sunken utility cut.', photo: IMG_POTHOLE, hAgo: 20 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to same-ward GBA Worker Team · Ward ${wHal2nd?.ward_no || '293'} (0.0 km).`, photo: null, hAgo: 19.9 },
        { actor: workerTrishaRow.full_name, role: 'worker', status: 'worker_assigned', note: 'Claimed assignment from Worker Team queue for evening cold-mix patch.', photo: null, hAgo: 17 },
      ],
    },
    // TC-07: On-Site Field Progress (work_in_progress) — BWSSB Drainage (Kavitha)
    {
      id: 'cmp-tc-07',
      ref: 'FXR-41007',
      cit: citMeera,
      category: 'Drainage',
      title: 'Blocked stormwater grate flooding Church Street kerb',
      description: 'Silted catch-pit causing standing stormwater spillover across pedestrian cobblestone walkway.',
      address: 'Church Street / MG Road Cross, Ashokanagar, Bengaluru',
      lat: 12.9746,
      lon: 77.6054,
      wardNo: wChurchSt?.ward_no || '275',
      wardName: wChurchSt?.ward_name || 'Ashokanagar',
      status: 'work_in_progress',
      dept: 'BWSSB',
      teamId: 'team-seed-bwssb-ashokanagar',
      teamName: `BWSSB Worker Team · Ward ${wChurchSt?.ward_no || '275'} (Ashokanagar)`,
      workerId: 'usr-wrk-kavitha',
      workerName: 'Kavitha S',
      photo: IMG_DRAINAGE,
      completionPhoto: null,
      completionNote: null,
      aiReason: 'Stormwater kerb grate blockage detected.',
      aiConfidence: 0.94,
      yesVotes: 0,
      noVotes: 0,
      createdH: 24,
      updatedH: 10,
      resolvedH: null,
      history: [
        { actor: citMeera.full_name, role: 'citizen', status: 'registered', note: 'Reported blocked Church Street catch pit.', photo: IMG_DRAINAGE, hAgo: 24 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to same-ward BWSSB Worker Team · Ward ${wChurchSt?.ward_no || '275'} (0.0 km).`, photo: null, hAgo: 23.9 },
        { actor: 'Kavitha S', role: 'worker', status: 'worker_assigned', note: 'Inspected drain grate on site.', photo: null, hAgo: 18 },
        { actor: 'Kavitha S', role: 'worker', status: 'work_in_progress', note: 'Jet-rodding & desilting silt chamber in progress; 60% cleared.', photo: null, hAgo: 10 },
      ],
    },
    // TC-08: Work In Progress assigned to Trisha Field ready for "Submit Final Evidence"
    {
      id: 'cmp-tc-08',
      ref: 'FXR-41008',
      cit: citizenTrishaRow,
      category: 'Potholes',
      title: 'Broken concrete slab at Whitefield ITPL Main Rd bus bay',
      description: 'Damaged concrete apron slab causing axle jolts for BMTC buses entering bay.',
      address: 'ITPL Main Road, Whitefield, Bengaluru',
      lat: 12.9698,
      lon: 77.7499,
      wardNo: wWhitefield?.ward_no || '196',
      wardName: wWhitefield?.ward_name || 'Whitefield',
      status: 'work_in_progress',
      dept: 'GBA',
      teamId: 'team-seed-gba-whitefield',
      teamName: `GBA Worker Team · Ward ${wWhitefield?.ward_no || '196'} (Whitefield East)`,
      workerId: workerTrishaRow.id,
      workerName: workerTrishaRow.full_name,
      photo: IMG_POTHOLE,
      completionPhoto: null,
      completionNote: null,
      aiReason: 'Damaged roadway apron slab at bus bay.',
      aiConfidence: 0.92,
      yesVotes: 0,
      noVotes: 0,
      createdH: 26,
      updatedH: 6,
      resolvedH: null,
      history: [
        { actor: citizenTrishaRow.full_name, role: 'citizen', status: 'registered', note: 'Submitted Whitefield bus bay crack photo.', photo: IMG_POTHOLE, hAgo: 26 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to GBA Worker Team · Ward ${wWhitefield?.ward_no || '196'} (Whitefield East) (0.0 km).`, photo: null, hAgo: 25.9 },
        { actor: workerTrishaRow.full_name, role: 'worker', status: 'worker_assigned', note: 'Claimed assignment from Worker Team.', photo: null, hAgo: 20 },
        { actor: workerTrishaRow.full_name, role: 'worker', status: 'work_in_progress', note: 'Barricaded lane and milled loose concrete; rapid-set mortar curing.', photo: null, hAgo: 6 },
      ],
    },
    // TC-09: Completed by Worker Team with Before/After photo proof — Resolved Today & Open for Citizen Vote
    {
      id: 'cmp-tc-09',
      ref: 'FXR-41009',
      cit: citizenTrishaRow,
      category: 'Potholes',
      title: 'Asphalt crater repaired on Hoysala Nagar 2nd Main',
      description: 'Deep intersection crater patched with hot-mix bitumen and compacted by GBA Worker Team.',
      address: '2nd Main Road, Hoysala Nagar, Bengaluru',
      lat: 12.9794,
      lon: 77.6345,
      wardNo: wHoysala?.ward_no || '46',
      wardName: wHoysala?.ward_name || 'Hoysala Nagara Central',
      status: 'resolved',
      dept: 'GBA',
      teamId: 'team-seed-gba-hoysala',
      teamName: `GBA Worker Team · Ward ${wHoysala?.ward_no || '46'} (Hoysala Nagara)`,
      workerId: workerTrishaRow.id,
      workerName: workerTrishaRow.full_name,
      photo: IMG_POTHOLE,
      completionPhoto: IMG_REPAIRED,
      completionNote: 'Milled damaged edges, compacted hot-mix asphalt patch, and repainted kerb markings.',
      aiReason: 'Severe asphalt road cavity at cross-street.',
      aiConfidence: 0.95,
      yesVotes: 1,
      noVotes: 0,
      createdH: 34,
      updatedH: 3,
      resolvedH: 3,
      history: [
        { actor: citizenTrishaRow.full_name, role: 'citizen', status: 'registered', note: 'Reported deep pothole outside bakery corner.', photo: IMG_POTHOLE, hAgo: 34 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to same-ward GBA Worker Team · Ward ${wHoysala?.ward_no || '46'}.`, photo: null, hAgo: 33.9 },
        { actor: workerTrishaRow.full_name, role: 'worker', status: 'worker_assigned', note: 'Claimed Hoysala Nagar road patch.', photo: null, hAgo: 28 },
        { actor: workerTrishaRow.full_name, role: 'worker', status: 'work_in_progress', note: 'Surface tack coat applied; hot-mix paver on site.', photo: null, hAgo: 12 },
        { actor: workerTrishaRow.full_name, role: 'worker', status: 'evidence_submitted', note: 'Milled damaged edges, compacted hot-mix asphalt patch, and repainted kerb markings.', photo: IMG_REPAIRED, hAgo: 3.1 },
        { actor: 'Fixuru Verification Engine', role: 'system', status: 'resolved', note: 'Repair photo evidence logged by Worker Team. Marked Resolved — open for resident verification vote.', photo: null, hAgo: 3 },
      ],
    },
    // TC-10: Streetlight Resolved by BESCOM Worker Team (Before/After Lux Proof)
    {
      id: 'cmp-tc-10',
      ref: 'FXR-41010',
      cit: citKarthik,
      category: 'Streetlight',
      title: 'LED luminaire driver replaced in Jayanagar 4th Block',
      description: 'Flickering 90W LED pole outside shopping complex repaired and lux-tested.',
      address: '11th Main Road, Jayanagar 4th Block, Bengaluru',
      lat: 12.9279,
      lon: 77.5838,
      wardNo: wJayanagar?.ward_no || '19',
      wardName: wJayanagar?.ward_name || 'Tilak Nagara',
      status: 'resolved',
      dept: 'BESCOM',
      teamId: 'team-seed-bescom-jayanagar',
      teamName: `BESCOM Worker Team · Ward ${wJayanagar?.ward_no || '19'} (Tilak Nagara)`,
      workerId: 'usr-wrk-deepak',
      workerName: 'Deepak Gowda',
      photo: IMG_STREETLIGHT,
      completionPhoto: IMG_STREETLIGHT,
      completionNote: 'Replaced LED driver module and verified dusk-to-dawn lux output.',
      aiReason: 'Municipal LED streetlamp pole fault.',
      aiConfidence: 0.9,
      yesVotes: 2,
      noVotes: 0,
      createdH: 40,
      updatedH: 4,
      resolvedH: 4,
      history: [
        { actor: citKarthik.full_name, role: 'citizen', status: 'registered', note: 'Reported flickering streetlamp.', photo: IMG_STREETLIGHT, hAgo: 40 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to BESCOM Worker Team · Ward ${wJayanagar?.ward_no || '19'}.`, photo: null, hAgo: 39.9 },
        { actor: 'Deepak Gowda', role: 'worker', status: 'worker_assigned', note: 'Assigned ladder truck.', photo: null, hAgo: 30 },
        { actor: 'Deepak Gowda', role: 'worker', status: 'evidence_submitted', note: 'Replaced LED driver module and verified dusk-to-dawn lux output.', photo: IMG_STREETLIGHT, hAgo: 4.1 },
        { actor: 'Fixuru Verification Engine', role: 'system', status: 'resolved', note: 'Completed by BESCOM Worker Team.', photo: null, hAgo: 4 },
      ],
    },
    // TC-11: Resolved Today + High Citizen Verification (Yes=4)
    {
      id: 'cmp-tc-11',
      ref: 'FXR-21904',
      cit: citMeera,
      category: 'Drainage',
      title: 'Stormwater drain grate rebuilt in New Bayappanahalli',
      description: 'Broken RCC drain cover replaced with heavy-duty cast iron grating and desilted.',
      address: 'Old Madras Road Service Lane, New Bayappanahalli, Bengaluru',
      lat: 12.9901,
      lon: 77.6302,
      wardNo: wBayappanahalli?.ward_no || '161',
      wardName: wBayappanahalli?.ward_name || 'Cox Town',
      status: 'resolved',
      dept: 'BWSSB',
      teamId: 'team-seed-bwssb-coxtown',
      teamName: `BWSSB Worker Team · Ward ${wBayappanahalli?.ward_no || '161'} (Cox Town)`,
      workerId: 'usr-wrk-kavitha',
      workerName: 'Kavitha S',
      photo: IMG_DRAINAGE,
      completionPhoto: IMG_DRAINAGE,
      completionNote: 'Installed heavy-duty cast iron storm grate and flushed 25m lateral culvert.',
      aiReason: 'Collapsed stormwater kerb inlet and debris.',
      aiConfidence: 0.93,
      yesVotes: 4,
      noVotes: 0,
      createdH: 48,
      updatedH: 1,
      resolvedH: 1.5,
      history: [
        { actor: citMeera.full_name, role: 'citizen', status: 'registered', note: 'Reported broken drain slab.', photo: IMG_DRAINAGE, hAgo: 48 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to BWSSB Worker Team · Ward ${wBayappanahalli?.ward_no || '161'}.`, photo: null, hAgo: 47.9 },
        { actor: 'Kavitha S', role: 'worker', status: 'work_in_progress', note: 'Removed broken slab and cleared silt.', photo: null, hAgo: 24 },
        { actor: 'Kavitha S', role: 'worker', status: 'evidence_submitted', note: 'Fitted heavy-duty grate and flushed culvert.', photo: IMG_DRAINAGE, hAgo: 1.6 },
        { actor: 'Fixuru Verification Engine', role: 'system', status: 'resolved', note: 'Completed by BWSSB Worker Team.', photo: null, hAgo: 1.5 },
        { actor: citMeera.full_name, role: 'citizen', status: 'resolved', note: 'Resident verified the repair is complete.', photo: null, hAgo: 1 },
      ],
    },
    // TC-12: BSWML Garbage Cleanup Resolved (Yes=2)
    {
      id: 'cmp-tc-12',
      ref: 'FXR-31880',
      cit: citizenTrishaRow,
      category: 'Garbage',
      title: 'Black-spot cleared & twin bins installed on 12th Main',
      description: 'Chronic corner waste dump cleared, lime-sanitized, and replaced with twin colour-coded bins.',
      address: '12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru',
      lat: 12.9708,
      lon: 77.6416,
      wardNo: wHal2nd?.ward_no || '293',
      wardName: wHal2nd?.ward_name || 'Indiranagar',
      status: 'resolved',
      dept: 'BSWML',
      teamId: 'team-seed-bswml-indiranagar',
      teamName: `BSWML Worker Team · Ward ${wHal2nd?.ward_no || '293'} (Indiranagar)`,
      workerId: 'usr-wrk-suresh',
      workerName: 'Suresh Babu',
      photo: IMG_GARBAGE,
      completionPhoto: IMG_REPAIRED,
      completionNote: 'Cleared 1.2 tonnes of mixed dump, washed kerb, and mounted twin dry/wet bins.',
      aiReason: 'Chronic street-corner waste accumulation.',
      aiConfidence: 0.94,
      yesVotes: 2,
      noVotes: 0,
      createdH: 72,
      updatedH: 20,
      resolvedH: 24,
      history: [
        { actor: citizenTrishaRow.full_name, role: 'citizen', status: 'registered', note: 'Reported corner waste black-spot.', photo: IMG_GARBAGE, hAgo: 72 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to BSWML Worker Team · Ward ${wHal2nd?.ward_no || '293'}.`, photo: null, hAgo: 71.9 },
        { actor: 'Suresh Babu', role: 'worker', status: 'evidence_submitted', note: 'Area swept, sanitized, and twin bins anchored.', photo: IMG_REPAIRED, hAgo: 24.1 },
        { actor: 'Fixuru Verification Engine', role: 'system', status: 'resolved', note: 'Completed by BSWML Worker Team.', photo: null, hAgo: 24 },
        { actor: citizenTrishaRow.full_name, role: 'citizen', status: 'resolved', note: 'Resident verified the repair is complete.', photo: null, hAgo: 20 },
      ],
    },
    // TC-13: Citizen Reopened Use Case (Resolved -> Citizen voted NO -> reopened to work_in_progress!)
    {
      id: 'cmp-tc-13',
      ref: 'FXR-29410',
      cit: citKarthik,
      category: 'Other',
      title: 'Fallen branch & broken kerb slab near Lalbagh East Gate',
      description: 'Large dead tree limb partially cleared, but jagged kerbstone edge still obstructing cycle track.',
      address: 'Double Road / Lalbagh East Gate, Hombegowda Nagara, Bengaluru',
      lat: 12.9522,
      lon: 77.5906,
      wardNo: wLalbagh?.ward_no || '266',
      wardName: wLalbagh?.ward_name || 'Hombegowda Nagara',
      status: 'work_in_progress',
      dept: 'GBA',
      teamId: 'team-seed-gba-hombegowda',
      teamName: `GBA Worker Team · Ward ${wLalbagh?.ward_no || '266'} (Hombegowda)`,
      workerId: 'usr-wrk-manoj',
      workerName: 'Manoj Shetty',
      photo: IMG_POTHOLE,
      completionPhoto: IMG_REPAIRED,
      completionNote: 'Cleared fallen branch; kerbstone edge repair pending after citizen reopen.',
      aiReason: 'Sidewalk obstruction & damaged footpath slab.',
      aiConfidence: 0.87,
      yesVotes: 0,
      noVotes: 1,
      createdH: 96,
      updatedH: 5,
      resolvedH: null,
      history: [
        { actor: citKarthik.full_name, role: 'citizen', status: 'registered', note: 'Reported fallen branch & footpath hazard.', photo: IMG_POTHOLE, hAgo: 96 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to GBA Worker Team · Ward ${wLalbagh?.ward_no || '266'}.`, photo: null, hAgo: 95.9 },
        { actor: 'Manoj Shetty', role: 'worker', status: 'evidence_submitted', note: 'Removed tree branches from carriageway.', photo: IMG_REPAIRED, hAgo: 36.1 },
        { actor: 'Fixuru Verification Engine', role: 'system', status: 'resolved', note: 'Completed by GBA Worker Team.', photo: null, hAgo: 36 },
        { actor: citKarthik.full_name, role: 'citizen', status: 'work_in_progress', note: 'Citizen reported issue is not resolved yet — reopened for assigned Worker Team (kerb slab still broken).', photo: null, hAgo: 5 },
      ],
    },
    // TC-14: Bengaluru North Corporation Coverage (Yelahanka)
    {
      id: 'cmp-tc-14',
      ref: 'FXR-41014',
      cit: citRohan,
      category: 'Potholes',
      title: 'Expansion joint gap on Yelahanka NH-44 service road',
      description: 'Widened expansion joint gap and broken tarmac near Kogilu Cross service lane.',
      address: 'BB Road Service Lane, Yelahanka, Bengaluru',
      lat: 13.1007,
      lon: 77.5963,
      wardNo: wYelahanka?.ward_no || '1',
      wardName: wYelahanka?.ward_name || 'Yelahanka',
      status: 'team_assigned',
      dept: 'GBA',
      teamId: 'team-seed-gba-yelahanka',
      teamName: `GBA Worker Team · Ward ${wYelahanka?.ward_no || '1'} (Yelahanka North)`,
      workerId: null,
      workerName: null,
      photo: IMG_POTHOLE,
      completionPhoto: null,
      completionNote: null,
      aiReason: 'Asphalt seam separation on high-speed service road.',
      aiConfidence: 0.91,
      yesVotes: 0,
      noVotes: 0,
      createdH: 11,
      updatedH: 10,
      resolvedH: null,
      history: [
        { actor: citRohan.full_name, role: 'citizen', status: 'registered', note: 'Pinned North Bengaluru service lane defect.', photo: IMG_POTHOLE, hAgo: 11 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to same-ward GBA Worker Team · Ward ${wYelahanka?.ward_no || '1'} (0.0 km).`, photo: null, hAgo: 10 },
      ],
    },
    // TC-15: Bengaluru East Corporation Coverage (Marathahalli Water Leak)
    {
      id: 'cmp-tc-15',
      ref: 'FXR-41015',
      cit: citSneha,
      category: 'Water Leak',
      title: 'Burst air-release valve near Marathahalli Bridge',
      description: 'Pressurized water spray along Outer Ring Road service lane beside multiplex ramp.',
      address: 'Outer Ring Road, Marathahalli, Bengaluru',
      lat: 12.9592,
      lon: 77.6974,
      wardNo: wMarathahalli?.ward_no || '196',
      wardName: wMarathahalli?.ward_name || 'Marathahalli',
      status: 'worker_assigned',
      dept: 'BWSSB',
      teamId: 'team-seed-bwssb-east',
      teamName: `BWSSB Worker Team · Ward ${wMarathahalli?.ward_no || '196'} (Marathahalli East)`,
      workerId: 'usr-wrk-kavitha',
      workerName: 'Kavitha S',
      photo: IMG_DRAINAGE,
      completionPhoto: null,
      completionNote: null,
      aiReason: 'Active pressurized roadside water main leak.',
      aiConfidence: 0.92,
      yesVotes: 0,
      noVotes: 0,
      createdH: 9,
      updatedH: 7,
      resolvedH: null,
      history: [
        { actor: citSneha.full_name, role: 'citizen', status: 'registered', note: 'Reported urgent ORR water leak.', photo: IMG_DRAINAGE, hAgo: 9 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to BWSSB Worker Team · Ward ${wMarathahalli?.ward_no || '196'}.`, photo: null, hAgo: 8.9 },
        { actor: 'Kavitha S', role: 'worker', status: 'worker_assigned', note: 'Shutting isolation valve and replacing gasket.', photo: null, hAgo: 7 },
      ],
    },
    // TC-16: Bengaluru West Corporation Coverage (Rajajinagar Electric Pole)
    {
      id: 'cmp-tc-16',
      ref: 'FXR-41016',
      cit: citSneha,
      category: 'Electric Pole',
      title: 'Leaning concrete street pole near Rajajinagar 1st Block',
      description: 'Spun-concrete pole tilted 15 degrees with sagging aerial bundled cable.',
      address: '10th Main, Rajajinagar 1st Block, Bengaluru',
      lat: 12.9982,
      lon: 77.553,
      wardNo: wRajajinagar?.ward_no || '1',
      wardName: wRajajinagar?.ward_name || 'Rajajinagar',
      status: 'team_assigned',
      dept: 'BESCOM',
      teamId: 'team-seed-bescom-west',
      teamName: `BESCOM Worker Team · Ward ${wRajajinagar?.ward_no || '1'} (Rajajinagar West)`,
      workerId: null,
      workerName: null,
      photo: IMG_STREETLIGHT,
      completionPhoto: null,
      completionNote: null,
      aiReason: 'Tilted distribution utility pole requiring plumb-realignment.',
      aiConfidence: 0.89,
      yesVotes: 0,
      noVotes: 0,
      createdH: 15,
      updatedH: 14,
      resolvedH: null,
      history: [
        { actor: citSneha.full_name, role: 'citizen', status: 'registered', note: 'Reported leaning pole in West Corporation.', photo: IMG_STREETLIGHT, hAgo: 15 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to same-ward BESCOM Worker Team · Ward ${wRajajinagar?.ward_no || '1'} (0.0 km).`, photo: null, hAgo: 14 },
      ],
    },
    // TC-17: No-Photo Manual Address Autocomplete + Auto-Routed to Nearest Adjacent GBA Worker Team
    {
      id: 'cmp-tc-17',
      ref: 'FXR-41017',
      cit: citizenTrishaRow,
      category: 'Other',
      title: 'Missing pedestrian Zebra crossing paint outside HSR BDA park',
      description: 'Faded crosswalk markings outside school gate reported via manual address search without photo attachment.',
      address: '27th Main Road, HSR Layout Sector 1, Bengaluru',
      lat: 12.9116,
      lon: 77.6389,
      wardNo: wHsrLayout?.ward_no || '148',
      wardName: wHsrLayout?.ward_name || 'HSR Layout',
      status: 'team_assigned',
      dept: 'GBA',
      teamId: nearGbaHsr?.teamId || 'team-seed-gba-hombegowda',
      teamName: nearGbaHsr?.teamName || `GBA Worker Team · Ward ${wLalbagh?.ward_no || '266'} (Hombegowda)`,
      workerId: null,
      workerName: null,
      photo: null,
      completionPhoto: null,
      completionNote: null,
      aiReason: null,
      aiConfidence: null,
      yesVotes: 0,
      noVotes: 0,
      createdH: 22,
      updatedH: 21.8,
      resolvedH: null,
      history: [
        { actor: citizenTrishaRow.full_name, role: 'citizen', status: 'registered', note: 'Submitted report via Bengaluru address lookup.', photo: null, hAgo: 22 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'ward_identified', note: `Matched to Ward ${wHsrLayout?.ward_no || '148'} (${wHsrLayout?.ward_name || 'HSR Layout'}).`, photo: null, hAgo: 21.95 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'department_identified', note: 'Auto-routed to GBA Road Markings desk.', photo: null, hAgo: 21.9 },
        {
          actor: 'Fixuru Routing Engine',
          role: 'system',
          status: 'team_assigned',
          note: `Auto-assigned to nearest GBA Worker Team: ${nearGbaHsr?.teamName || 'GBA Worker Team'} (${nearGbaHsr ? nearGbaHsr.distanceKm.toFixed(1) : '6.8'} km from complaint pin).`,
          photo: null,
          hAgo: 21.8,
        },
      ],
    },
    // TC-18: Full Lifecycle Closed & Resident-Verified (Residency Rd, Central Corp)
    {
      id: 'cmp-tc-18',
      ref: 'FXR-41018',
      cit: citMeera,
      category: 'Potholes',
      title: 'Resurfaced sunken manhole & asphalt strip on Residency Rd',
      description: 'Raised sunken telecom chamber cover flush with carriageway and sealed 12m asphalt strip.',
      address: 'Residency Road near Cash Pharmacy, Ashokanagar, Bengaluru',
      lat: 12.9675,
      lon: 77.6041,
      wardNo: wResidency?.ward_no || '275',
      wardName: wResidency?.ward_name || 'Ashokanagar',
      status: 'resolved',
      dept: 'GBA',
      teamId: 'team-seed-gba-hombegowda',
      teamName: `GBA Worker Team · Ward ${wLalbagh?.ward_no || '266'} (Hombegowda)`,
      workerId: 'usr-wrk-manoj',
      workerName: 'Manoj Shetty',
      photo: IMG_POTHOLE,
      completionPhoto: IMG_REPAIRED,
      completionNote: 'Re-leveled chamber frame flush with road grade and rolled fresh hot-mix layer.',
      aiReason: 'Sunken utility chamber & surrounding asphalt distress.',
      aiConfidence: 0.95,
      yesVotes: 3,
      noVotes: 0,
      createdH: 120,
      updatedH: 12,
      resolvedH: 14,
      history: [
        { actor: citMeera.full_name, role: 'citizen', status: 'registered', note: 'Reported sunken chamber hazard.', photo: IMG_POTHOLE, hAgo: 120 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to nearest GBA Worker Team: GBA Worker Team · Ward ${wLalbagh?.ward_no || '266'} (1.9 km).`, photo: null, hAgo: 119.9 },
        { actor: 'Manoj Shetty', role: 'worker', status: 'worker_assigned', note: 'Claimed Residency Road repair.', photo: null, hAgo: 110 },
        { actor: 'Manoj Shetty', role: 'worker', status: 'evidence_submitted', note: 'Re-leveled chamber frame flush with road grade and rolled fresh hot-mix layer.', photo: IMG_REPAIRED, hAgo: 14.1 },
        { actor: 'Fixuru Verification Engine', role: 'system', status: 'resolved', note: 'Repair photo evidence logged by GBA Worker Team.', photo: null, hAgo: 14 },
        { actor: citMeera.full_name, role: 'citizen', status: 'resolved', note: 'Resident verified the repair is complete.', photo: null, hAgo: 12 },
      ],
    },
    // TC-19: Multi-Day Trend + Reopened Contrast in Ward 19 (Tilak Nagara)
    {
      id: 'cmp-tc-19',
      ref: 'FXR-41019',
      cit: citSneha,
      category: 'Electric Pole',
      title: 'Sparking feeder fuse box near Jayanagar 3rd Block park',
      description: 'Loose neutral lug inside pole-mounted box sparked during rain; reopened by citizen for permanent seal.',
      address: '9th Main Road, Tilak Nagara, Jayanagar, Bengaluru',
      lat: 12.9292,
      lon: 77.5861,
      wardNo: wJayanagar?.ward_no || '19',
      wardName: wJayanagar?.ward_name || 'Tilak Nagara',
      status: 'work_in_progress',
      dept: 'BESCOM',
      teamId: 'team-seed-bescom-jayanagar',
      teamName: `BESCOM Worker Team · Ward ${wJayanagar?.ward_no || '19'} (Tilak Nagara)`,
      workerId: 'usr-wrk-deepak',
      workerName: 'Deepak Gowda',
      photo: IMG_STREETLIGHT,
      completionPhoto: null,
      completionNote: null,
      aiReason: 'Exposed utility fuse box requiring insulated weatherproof cover.',
      aiConfidence: 0.91,
      yesVotes: 1,
      noVotes: 1,
      createdH: 70,
      updatedH: 26,
      resolvedH: null,
      history: [
        { actor: citSneha.full_name, role: 'citizen', status: 'registered', note: 'Reported sparking pole fuse box.', photo: IMG_STREETLIGHT, hAgo: 70 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to same-ward BESCOM Worker Team · Ward ${wJayanagar?.ward_no || '19'}.`, photo: null, hAgo: 69.9 },
        { actor: 'Deepak Gowda', role: 'worker', status: 'evidence_submitted', note: 'Replaced neutral connector.', photo: IMG_STREETLIGHT, hAgo: 45 },
        { actor: citSneha.full_name, role: 'citizen', status: 'work_in_progress', note: 'Citizen reported issue is not resolved yet — weatherproof cover still missing.', photo: null, hAgo: 26 },
      ],
    },
    // TC-20: Second Resolved Case in Ward 275 (Ashokanagar) for High-Grade A+ Accountability Index & Graphs
    {
      id: 'cmp-tc-20',
      ref: 'FXR-41020',
      cit: citizenTrishaRow,
      category: 'Garbage',
      title: 'Overflowing commercial bin cleared on Brigade Road Cross',
      description: 'Overflowing footpath bin emptied, jet-washed, and restored ahead of weekend footfall.',
      address: 'Brigade Road / Rest House Crescent, Ashokanagar, Bengaluru',
      lat: 12.9735,
      lon: 77.6068,
      wardNo: wChurchSt?.ward_no || '275',
      wardName: wChurchSt?.ward_name || 'Ashokanagar',
      status: 'resolved',
      dept: 'BSWML',
      teamId: 'team-seed-bswml-indiranagar',
      teamName: `BSWML Worker Team · Ward ${wHal2nd?.ward_no || '293'} (Indiranagar)`,
      workerId: 'usr-wrk-suresh',
      workerName: 'Suresh Babu',
      photo: IMG_GARBAGE,
      completionPhoto: IMG_REPAIRED,
      completionNote: 'Bin emptied, footpath sanitized, and QR collection tag updated.',
      aiReason: 'Commercial waste receptacle overflow.',
      aiConfidence: 0.94,
      yesVotes: 5,
      noVotes: 0,
      createdH: 52,
      updatedH: 30,
      resolvedH: 32,
      history: [
        { actor: citizenTrishaRow.full_name, role: 'citizen', status: 'registered', note: 'Reported overflowing Brigade Road bin.', photo: IMG_GARBAGE, hAgo: 52 },
        { actor: 'Fixuru Routing Engine', role: 'system', status: 'team_assigned', note: `Auto-assigned to nearest BSWML Worker Team (3.7 km from pin).`, photo: null, hAgo: 51.9 },
        { actor: 'Suresh Babu', role: 'worker', status: 'evidence_submitted', note: 'Cleared & washed area.', photo: IMG_REPAIRED, hAgo: 32.1 },
        { actor: 'Fixuru Verification Engine', role: 'system', status: 'resolved', note: 'Completed by BSWML Worker Team.', photo: null, hAgo: 32 },
        { actor: citizenTrishaRow.full_name, role: 'citizen', status: 'resolved', note: 'Resident verified the repair is complete.', photo: null, hAgo: 30 },
      ],
    },
  ];

  const insertComplaint = db.prepare(`
    INSERT INTO complaints (
      id, reference, citizen_id, citizen_name, citizen_email, citizen_phone,
      category, title, description, address, latitude, longitude,
      ward_no, ward_name, status, department_id, department_name,
      assigned_team_id, assigned_team_name, assigned_worker_id, assigned_worker_name,
      photo_data_url, completion_photo_url, completion_note,
      classification_reason, classification_confidence,
      yes_votes, no_votes, created_at, updated_at, resolved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
  `);

  const insertHistory = db.prepare(`
    INSERT INTO complaint_history (id, complaint_id, actor_name, actor_role, status, note, photo_data_url, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const c of cases) {
    await insertComplaint.run(
      c.id,
      c.ref,
      c.cit.id,
      c.cit.full_name,
      c.cit.email,
      c.cit.phone,
      c.category,
      c.title,
      c.description,
      c.address,
      c.lat,
      c.lon,
      c.wardNo,
      c.wardName,
      c.status,
      c.dept,
      DEPARTMENT_NAMES[c.dept] || c.dept,
      c.teamId,
      c.teamName,
      c.workerId,
      c.workerName,
      c.photo,
      c.completionPhoto,
      c.completionNote,
      c.aiReason,
      c.aiConfidence,
      c.yesVotes,
      c.noVotes,
      hoursAgo(c.createdH),
      hoursAgo(c.updatedH),
      c.resolvedH !== null ? hoursAgo(c.resolvedH) : null,
    );

    for (const [idx, h] of c.history.entries()) {
      await insertHistory.run(
        `hist-${c.id}-${idx + 1}`,
        c.id,
        h.actor,
        h.role,
        h.status,
        h.note,
        h.photo,
        hoursAgo(h.hAgo),
      );
    }
  }

  // Seed matching citizen verification votes
  const insertVote = db.prepare('INSERT INTO complaint_votes (complaint_id, user_id, vote, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING');
  await insertVote.run('cmp-tc-09', citizenTrishaRow.id, 'yes', hoursAgo(2.8));
  await insertVote.run('cmp-tc-10', 'usr-cit-karthik', 'yes', hoursAgo(3.8));
  await insertVote.run('cmp-tc-10', 'usr-cit-meera', 'yes', hoursAgo(3.5));
  await insertVote.run('cmp-tc-11', citizenTrishaRow.id, 'yes', hoursAgo(1.2));
  await insertVote.run('cmp-tc-11', 'usr-cit-karthik', 'yes', hoursAgo(1.1));
  await insertVote.run('cmp-tc-11', 'usr-cit-meera', 'yes', hoursAgo(1.0));
  await insertVote.run('cmp-tc-11', 'usr-cit-rohan', 'yes', hoursAgo(0.9));
  await insertVote.run('cmp-tc-12', citizenTrishaRow.id, 'yes', hoursAgo(20));
  await insertVote.run('cmp-tc-12', 'usr-cit-sneha', 'yes', hoursAgo(19));
  await insertVote.run('cmp-tc-13', 'usr-cit-karthik', 'no', hoursAgo(5));
  await insertVote.run('cmp-tc-18', 'usr-cit-meera', 'yes', hoursAgo(12));
  await insertVote.run('cmp-tc-18', 'usr-cit-rohan', 'yes', hoursAgo(11));
  await insertVote.run('cmp-tc-18', 'usr-cit-sneha', 'yes', hoursAgo(10));
  await insertVote.run('cmp-tc-19', 'usr-cit-sneha', 'no', hoursAgo(26));
  await insertVote.run('cmp-tc-19', 'usr-cit-rohan', 'yes', hoursAgo(44));
  await insertVote.run('cmp-tc-20', citizenTrishaRow.id, 'yes', hoursAgo(30));
  await insertVote.run('cmp-tc-20', 'usr-cit-meera', 'yes', hoursAgo(29));
  await insertVote.run('cmp-tc-20', 'usr-cit-karthik', 'yes', hoursAgo(28));
  await insertVote.run('cmp-tc-20', 'usr-cit-rohan', 'yes', hoursAgo(27));
  await insertVote.run('cmp-tc-20', 'usr-cit-sneha', 'yes', hoursAgo(26));

  // Seed live unread notifications for primary Citizen & Field Worker
  const insertNotif = db.prepare(`
    INSERT INTO notifications (id, user_id, complaint_id, title, body, read_at, created_at)
    VALUES (?, ?, ?, ?, ?, NULL, ?) ON CONFLICT DO NOTHING
  `);
  await insertNotif.run('ntf-seed-1', citizenTrishaRow.id, 'cmp-tc-09', 'Work completed · FXR-41009', 'GBA Worker Team uploaded repair photos for Hoysala Nagar 2nd Main. Verify if fixed on site.', hoursAgo(3));
  await insertNotif.run('ntf-seed-2', citizenTrishaRow.id, 'cmp-tc-04', 'Worker Team assigned · FXR-23702', 'BESCOM Worker Team · Ward 272 (Domluru) auto-assigned to your Domlur report.', hoursAgo(13));
  await insertNotif.run('ntf-seed-3', workerTrishaRow.id, 'cmp-tc-06', 'Active task · FXR-41006', 'Sunken trench patch along 12th Main Indiranagar awaits field note / completion photo.', hoursAgo(17));
  await insertNotif.run('ntf-seed-4', workerTrishaRow.id, 'cmp-tc-08', 'Work in progress · FXR-41008', 'Upload after-repair photo evidence for Whitefield ITPL Main Rd bus bay.', hoursAgo(6));

  await db.prepare("INSERT INTO meta_flags (key, value) VALUES ('sample_seed_v3', ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value").run(nowIso);
}
