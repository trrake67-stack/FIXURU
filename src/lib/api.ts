// In-memory session token store (never saved to localStorage/sessionStorage; server cookie handles browser refreshes)
let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export interface UserProfile {
  id: string;
  role: 'citizen' | 'worker' | 'admin';
  full_name: string;
  email: string;
  phone: string | null;
  department_id: string | null;
  ward_no: string | null;
}

export interface ComplaintHistoryItem {
  id: string;
  actor_name: string;
  actor_role: string;
  status: string;
  note: string;
  photo_data_url: string | null;
  created_at: string;
}

export interface Complaint {
  id: string;
  reference: string;
  citizen_id: string;
  citizen_name: string;
  citizen_email: string;
  citizen_phone?: string | null;
  category: string;
  title: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  ward_no: string | null;
  ward_name: string | null;
  status: string;
  department_id: string;
  department_name: string;
  assigned_team_id: string | null;
  assigned_team_name: string | null;
  assigned_worker_id: string | null;
  assigned_worker_name: string | null;
  photo_data_url: string | null;
  completion_photo_url: string | null;
  completion_note: string | null;
  classification_reason: string | null;
  classification_confidence: number | null;
  yes_votes: number;
  no_votes: number;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  history: ComplaintHistoryItem[];
  votes: {
    yes: number;
    no: number;
    user_vote: 'yes' | 'no' | null;
  };
}

export interface MapMarkerItem {
  id: string;
  reference: string;
  category: string;
  title: string;
  address: string;
  latitude: number;
  longitude: number;
  ward_no: string | null;
  ward_name: string | null;
  status: string;
  department_id: string;
  created_at: string;
}

export interface WardSummary {
  ward_no: string;
  ward_name: string;
  zone: string;
  corporation: string;
  population: number;
  area_sq_km: number;
  center: [number, number];
  centroid_lat?: number;
  centroid_lon?: number;
  total_complaints: number;
  open_complaints: number;
  resolved_complaints: number;
  reopened_complaints?: number;
  team_count: number;
  nearest_team_name?: string | null;
  nearest_team_km?: number | null;
  avg_resolution_hours: number | null;
  verified_yes_votes: number;
  verified_no_votes?: number;
  resolution_rate_pct?: number;
  sla_compliance_pct: number;
  citizen_trust_pct?: number;
  worker_team_readiness_pct?: number;
  accountability_index: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D';
}

export interface CityWardsSummary {
  totalWards: number;
  cityAvgIndex: number;
  totalWorkerTeams: number;
  corporations: Array<{
    corporation: string;
    wardCount: number;
    totalComplaints: number;
    openComplaints: number;
    resolvedComplaints: number;
    workerTeams: number;
    avgAccountabilityIndex: number;
    population: number;
  }>;
  gradeDistribution: Array<{
    grade: 'A+' | 'A' | 'B' | 'C' | 'D';
    count: number;
  }>;
  departmentBreakdown: Array<{
    departmentId: string;
    label: string;
    total: number;
    resolved: number;
    open: number;
    teams: number;
  }>;
}

export interface NearestWorkerTeamMatch {
  teamId: string;
  teamName: string;
  departmentId: string;
  wardNo: string;
  wardName: string;
  distanceKm: number;
  isSameWard: boolean;
  members: Array<{
    id: string;
    full_name: string;
    email: string;
    phone: string | null;
  }>;
}

export interface WardAnalytics {
  ward: WardSummary;
  statusBreakdown: Array<{ key: string; label: string; color: string; count: number }>;
  categoryBreakdown: Array<{
    category: string;
    dept: string;
    count: number;
    resolved: number;
    open: number;
    color: string;
  }>;
  departmentBreakdown: Array<{ departmentId: string; count: number; resolved: number; open: number }>;
  trend7d: Array<{ dateKey: string; label: string; filed: number; resolved: number }>;
  nearestWorkerTeams: NearestWorkerTeamMatch[];
  complaints: Complaint[];
}

export interface NotificationItem {
  id: string;
  user_id: string;
  complaint_id: string | null;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface OverviewData {
  metrics: {
    wardsCovered: number;
    totalComplaints: number;
    resolvedComplaints: number;
    resolvedToday: number;
    citizensCount: number;
    avgFirstActionHours: number;
    residentVerifiedPct: number;
  };
  recentComplaints: Array<{
    id: string;
    reference: string;
    category: string;
    title: string;
    address: string;
    ward_no: string | null;
    ward_name: string | null;
    status: string;
    created_at: string;
  }>;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'Fixuru',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (res.status === 429 && data?.status === 'RESOURCE_EXHAUSTED') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }

  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getOverview: () => request<OverviewData>('/api/public/overview'),

  sendOtp: (payload: {
    mode: 'signIn' | 'signUp';
    accountType: 'citizen' | 'staff';
    email?: string;
    phone: string;
    fullName?: string;
    departmentId?: string;
    wardNo?: string;
  }) =>
    request<{ ok: boolean; email: string; maskedEmail?: string; phone?: string; message: string }>('/api/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyOtp: (payload: { email?: string; phone?: string; code: string; accountType: 'citizen' | 'staff' }) =>
    request<{ token: string; profile: UserProfile }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminStatus: () =>
    request<{ bootstrapped: boolean; adminEmailHint: string }>('/api/auth/admin-status'),

  adminBootstrap: (payload: { fullName: string; email: string; password: string }) =>
    request<{ token: string; profile: UserProfile }>('/api/auth/admin-bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminLogin: (payload: { email: string; password: string }) =>
    request<{ token: string; profile: UserProfile }>('/api/auth/admin-login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => request<{ profile: UserProfile }>('/api/auth/me'),

  signOut: () => request<{ ok: boolean }>('/api/auth/signout', { method: 'POST' }),

  getWardsSummary: (q = '') =>
    request<{ wards: WardSummary[]; citySummary?: CityWardsSummary }>(
      `/api/wards/summary${q ? `?q=${encodeURIComponent(q)}` : ''}`,
    ),

  getWardAnalytics: (wardNo: string) =>
    request<WardAnalytics>(`/api/wards/${encodeURIComponent(wardNo)}/analytics`),

  getWardsGeoJson: async () => {
    const res = await fetch('/api/wards/geojson', { credentials: 'include' });
    return res.json();
  },

  lookupWard: (lat: number, lon: number) =>
    request<{ ward: WardSummary | null }>(`/api/wards/lookup?lat=${lat}&lon=${lon}`),

  reverseGeocode: (lat: number, lon: number) =>
    request<{ address: string; ward: WardSummary | null }>(`/api/geocode/reverse?lat=${lat}&lon=${lon}`),

  placesAutocomplete: (input: string, sessionToken?: string) =>
    request<{
      suggestions: Array<{
        placeId: string;
        description: string;
        mainText: string;
        secondaryText: string;
        lat: number | null;
        lon: number | null;
      }>;
    }>('/api/places/autocomplete', {
      method: 'POST',
      body: JSON.stringify({ input, sessionToken }),
    }),

  forwardGeocode: (address: string, placeId?: string) => {
    const qs = new URLSearchParams();
    if (address) qs.set('address', address);
    if (placeId) qs.set('placeId', placeId);
    return request<{ lat: number; lon: number; address: string; ward: WardSummary | null }>(
      `/api/geocode/forward?${qs.toString()}`,
    );
  },

  suggestCategory: (imageBase64: string) =>
    request<{ predicted?: boolean; category: string; confidence: number; reason: string; suggestedTitle: string }>(
      '/api/suggest-category',
      {
        method: 'POST',
        body: JSON.stringify({ imageBase64 }),
      },
    ),

  getMapComplaints: (params: { status?: string; category?: string; ward?: string; department?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.category) qs.set('category', params.category);
    if (params.ward) qs.set('ward', params.ward);
    if (params.department) qs.set('department', params.department);
    const s = qs.toString();
    return request<{ markers: MapMarkerItem[] }>(`/api/map/complaints${s ? `?${s}` : ''}`);
  },

  getComplaints: () =>
    request<{ complaints: Complaint[]; myComplaints: Complaint[] }>('/api/complaints'),

  getComplaint: (id: string) =>
    request<{ complaint: Complaint }>(`/api/complaints/${encodeURIComponent(id)}`),

  createComplaint: (payload: {
    category: string;
    title: string;
    description: string;
    address: string;
    latitude: number;
    longitude: number;
    photoDataUrl: string | null;
    citizenPhone?: string;
    classificationReason?: string | null;
    classificationConfidence?: number | null;
  }) =>
    request<{ complaint: Complaint }>('/api/complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  voteComplaint: (id: string, vote: 'yes' | 'no') =>
    request<{ complaint: Complaint }>(`/api/complaints/${encodeURIComponent(id)}/vote`, {
      method: 'PATCH',
      body: JSON.stringify({ vote }),
    }),

  getNotifications: () =>
    request<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications'),

  readAllNotifications: () =>
    request<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),

  readNotification: (id: string) =>
    request<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),

  getWorkerWorkspace: () =>
    request<{
      me: UserProfile;
      complaints: Complaint[];
      teams: Array<{ id: string; name: string; department_id: string; ward_no: string }>;
    }>('/api/worker/workspace'),

  acknowledgeComplaint: (id: string) =>
    request<{ complaint: Complaint }>(`/api/worker/complaints/${encodeURIComponent(id)}/acknowledge`, {
      method: 'POST',
    }),

  addWorkerNote: (id: string, note: string, photoDataUrl: string | null = null) =>
    request<{ complaint: Complaint }>(`/api/worker/complaints/${encodeURIComponent(id)}/notes`, {
      method: 'POST',
      body: JSON.stringify({ note, photoDataUrl }),
    }),

  submitCompletionEvidence: (id: string, note: string, photoDataUrl: string) =>
    request<{ complaint: Complaint }>(`/api/worker/complaints/${encodeURIComponent(id)}/submit-evidence`, {
      method: 'POST',
      body: JSON.stringify({ note, photoDataUrl }),
    }),

  reviewEvidence: (id: string, decision: 'approve' | 'rework', comment: string) =>
    request<{ complaint: Complaint }>(`/api/worker/complaints/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, comment }),
    }),

  getAdminOverview: (filters: { status?: string; department?: string; ward?: string } = {}) => {
    const qs = new URLSearchParams();
    if (filters.status) qs.set('status', filters.status);
    if (filters.department) qs.set('department', filters.department);
    if (filters.ward) qs.set('ward', filters.ward);
    const s = qs.toString();
    return request<{
      metrics: {
        total: number;
        open: number;
        resolved: number;
        underReview: number;
        workersCount: number;
        teamsCount: number;
      };
      complaints: Complaint[];
      teams: Array<{
        id: string;
        name: string;
        department_id: string;
        ward_no: string;
        members: Array<{ id: string; full_name: string; email: string; phone: string | null }>;
      }>;
      workers: Array<{
        id: string;
        full_name: string;
        email: string;
        phone: string | null;
        department_id: string | null;
        ward_no: string | null;
      }>;
      citizens: Array<{ id: string; full_name: string; email: string; phone: string | null; created_at: string }>;
      departments: Array<{ id: string; label: string }>;
    }>(`/api/admin/overview${s ? `?${s}` : ''}`);
  },

  assignComplaint: (
    id: string,
    payload: { departmentId?: string; teamId?: string; workerId?: string; note?: string },
  ) =>
    request<{ complaint: Complaint }>(`/api/admin/complaints/${encodeURIComponent(id)}/assign`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export function subscribeEvents(onEvent: (eventName: string, payload: unknown) => void): () => void {
  const es = new EventSource('/api/events');
  const handle = (name: string) => (ev: MessageEvent) => {
    try {
      onEvent(name, JSON.parse(ev.data));
    } catch {
      onEvent(name, {});
    }
  };
  const onCreated = handle('complaint:created');
  const onUpdated = handle('complaint:updated');
  es.addEventListener('complaint:created', onCreated);
  es.addEventListener('complaint:updated', onUpdated);
  return () => {
    es.removeEventListener('complaint:created', onCreated);
    es.removeEventListener('complaint:updated', onUpdated);
    es.close();
  };
}
