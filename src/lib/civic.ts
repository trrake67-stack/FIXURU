export type CivicCategory =
  | 'Potholes'
  | 'Streetlight'
  | 'Drainage'
  | 'Garbage'
  | 'Water Leak'
  | 'Electric Pole'
  | 'Other';

export type ComplaintStatus =
  | 'registered'
  | 'ward_identified'
  | 'department_identified'
  | 'team_assigned'
  | 'worker_assigned'
  | 'work_in_progress'
  | 'evidence_submitted'
  | 'under_review'
  | 'resolved';

export type DepartmentId = 'GBA' | 'BWSSB' | 'BESCOM' | 'BSWML';

export const BENGALURU_CENTER = { lat: 12.9716, lng: 77.5946 };

export const CATEGORIES: Array<{
  id: CivicCategory;
  label: string;
  dept: DepartmentId;
  color: string;
  description: string;
}> = [
  { id: 'Potholes', label: 'Potholes & Roads', dept: 'GBA', color: '#e8290b', description: 'Road craters, broken asphalt, damaged footpaths' },
  { id: 'Streetlight', label: 'Streetlights', dept: 'BESCOM', color: '#c18a22', description: 'Dark street stretches, flickering LED fixtures' },
  { id: 'Drainage', label: 'Stormwater & Drains', dept: 'BWSSB', color: '#357a91', description: 'Clogged drains, overflowing manholes, waterlogging' },
  { id: 'Garbage', label: 'Solid Waste & Dumping', dept: 'BSWML', color: '#4f8767', description: 'Uncollected waste blackspots, overflow bins' },
  { id: 'Water Leak', label: 'Water Pipe Leaks', dept: 'BWSSB', color: '#2b6cb0', description: 'Burst mains, valve seepage, pressure loss' },
  { id: 'Electric Pole', label: 'Electric Poles & Lines', dept: 'BESCOM', color: '#d97706', description: 'Tilted poles, exposed transformer boxes, sagging cables' },
  { id: 'Other', label: 'Other Civic Hazard', dept: 'GBA', color: '#575246', description: 'Fallen tree branches, damaged signage, safety hazards' },
];

export const DEPARTMENTS: Array<{ id: DepartmentId; label: string }> = [
  { id: 'GBA', label: 'GBA · Greater Bengaluru Authority (Roads & Civil)' },
  { id: 'BWSSB', label: 'BWSSB · Bengaluru Water Supply & Sewerage Board' },
  { id: 'BESCOM', label: 'BESCOM · Bangalore Electricity Supply Company' },
  { id: 'BSWML', label: 'BSWML · Bengaluru Solid Waste Management' },
];

export const STATUS_META: Record<
  ComplaintStatus,
  { label: string; short: string; color: string; bg: string; step: number }
> = {
  registered: { label: 'Registered', short: 'Registered', color: '#575246', bg: '#ebe6d9', step: 1 },
  ward_identified: { label: 'Ward Identified', short: 'Ward Matched', color: '#357a91', bg: '#e0f0f5', step: 2 },
  department_identified: { label: 'Department Assigned', short: 'Dept Routed', color: '#357a91', bg: '#e0f0f5', step: 3 },
  team_assigned: { label: 'Worker Team Assigned', short: 'Worker Team', color: '#c18a22', bg: '#fbf1d8', step: 4 },
  worker_assigned: { label: 'Worker Claimed', short: 'Worker Claimed', color: '#dc713d', bg: '#fbe7dc', step: 5 },
  work_in_progress: { label: 'Work In Progress', short: 'In Progress', color: '#e8290b', bg: '#fde2dd', step: 6 },
  evidence_submitted: { label: 'Evidence Submitted', short: 'Evidence Ready', color: '#7c3aed', bg: '#ede9fe', step: 7 },
  under_review: { label: 'QA Audit', short: 'QA Audit', color: '#7c3aed', bg: '#ede9fe', step: 8 },
  resolved: { label: 'Resolved & Verified', short: 'Resolved', color: '#4f8767', bg: '#e1f0e7', step: 9 },
};

export const LIFECYCLE_STEPS: Array<{ key: ComplaintStatus; label: string }> = [
  { key: 'registered', label: 'Submitted' },
  { key: 'ward_identified', label: 'Ward Match' },
  { key: 'department_identified', label: 'Department' },
  { key: 'team_assigned', label: 'Worker Team' },
  { key: 'worker_assigned', label: 'Worker' },
  { key: 'work_in_progress', label: 'Field Work' },
  { key: 'evidence_submitted', label: 'Evidence' },
  { key: 'under_review', label: 'Audit' },
  { key: 'resolved', label: 'Resolved' },
];

export function statusProgressPct(status: string): number {
  const meta = STATUS_META[status as ComplaintStatus];
  if (!meta) return 12;
  return Math.round((meta.step / 9) * 100);
}

export function formatRelativeDate(iso: string | null | undefined): string {
  if (!iso) return 'Just now';
  const diffMs = Date.now() - Date.parse(iso);
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getGps(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported in this browser.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => reject(new Error(err.message || 'Location access was denied.')),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 },
    );
  });
}

export async function fileToJpegDataUrl(file: File, maxSide = 1280, quality = 0.82): Promise<string> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to read image file.'));
      el.src = bitmapUrl;
    });
    return drawToJpeg(img, maxSide, quality);
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function drawToJpeg(
  source: HTMLImageElement | HTMLVideoElement,
  maxSide = 1280,
  quality = 0.82,
): string {
  const w = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const h = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  const scale = Math.min(1, maxSide / Math.max(w || 1, h || 1));
  const outW = Math.max(1, Math.round((w || 640) * scale));
  const outH = Math.max(1, Math.round((h || 480) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(source, 0, 0, outW, outH);
  return canvas.toDataURL('image/jpeg', quality);
}
