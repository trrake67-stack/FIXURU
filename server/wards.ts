import fs from 'fs';

export interface WardFeature {
  type: 'Feature';
  properties: {
    KGISWardID?: number;
    KGISWardCode?: string;
    LGD_WardCode?: number;
    KGISWardNo?: string;
    KGISWardName?: string;
    KGISTownCode?: string;
    ward_no?: string;
    ward_name?: string;
    zone?: string;
    zone_name?: string;
    corporation?: string;
    population?: number;
  };
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

export interface WardMeta {
  ward_no: string;
  ward_name: string;
  zone: string;
  corporation: string;
  population: number;
  area_sq_km: number;
  center: [number, number];
  kgis_ward_id: number;
  kgis_ward_code: string;
  centroid_lat: number;
  centroid_lon: number;
  min_lat: number;
  max_lat: number;
  min_lon: number;
  max_lon: number;
}

export interface IndexedWard {
  meta: WardMeta;
  rings: number[][][];
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

let cachedGeoJsonRaw: string | null = null;
let cachedWards: IndexedWard[] | null = null;

function extractRings(geometry: WardFeature['geometry']): number[][][] {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') {
    const coords = geometry.coordinates as number[][][];
    return coords[0] ? [coords[0]] : [];
  }
  if (geometry.type === 'MultiPolygon') {
    const polys = geometry.coordinates as number[][][][];
    return polys.map((p) => p[0]).filter(Boolean);
  }
  return [];
}

function pointInRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function getWardsGeoJsonRaw(): string {
  if (cachedGeoJsonRaw) return cachedGeoJsonRaw;
  const filePath = [
    new URL('../data/bengaluru_wards.geojson', import.meta.url),
    new URL('../../data/bengaluru_wards.geojson', import.meta.url),
    new URL('./data/bengaluru_wards.geojson', import.meta.url),
  ].find((candidate) => fs.existsSync(candidate));
  if (!filePath) {
    cachedGeoJsonRaw = JSON.stringify({ type: 'FeatureCollection', name: 'BBMP', features: [] });
    return cachedGeoJsonRaw;
  }
  cachedGeoJsonRaw = fs.readFileSync(filePath, 'utf8');
  return cachedGeoJsonRaw;
}

export function getIndexedWards(): IndexedWard[] {
  if (cachedWards) return cachedWards;
  const raw = getWardsGeoJsonRaw();
  const parsed = JSON.parse(raw) as { features?: WardFeature[] };
  const list: IndexedWard[] = [];

  for (const f of parsed.features ?? []) {
    const props = f.properties;
    if (!props) continue;
    const rings = extractRings(f.geometry);
    let minLat = 90;
    let maxLat = -90;
    let minLon = 180;
    let maxLon = -180;
    let sumLat = 0;
    let sumLon = 0;
    let count = 0;

    for (const ring of rings) {
      for (const pt of ring) {
        const lon = pt[0];
        const lat = pt[1];
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        sumLon += lon;
        sumLat += lat;
        count += 1;
      }
    }

    if (count === 0) continue;

    const centroidLat = sumLat / count;
    const centroidLon = sumLon / count;
    const wardNo = String(props.ward_no || props.KGISWardNo || '');
    const wardName = String(props.ward_name || props.KGISWardName || '');
    const approxAreaSqKm =
      Math.max(0.2, Number(((maxLat - minLat) * 111 * (maxLon - minLon) * 108 * 0.65).toFixed(2)));

    const rawCorp = String(props.corporation || 'Central').trim();
    const corporation = rawCorp.startsWith('Bengaluru') ? rawCorp : `Bengaluru ${rawCorp}`;

    list.push({
      meta: {
        ward_no: wardNo,
        ward_name: wardName,
        zone: String(props.zone || props.zone_name || corporation),
        corporation,
        population: Number(props.population || 0),
        area_sq_km: approxAreaSqKm,
        center: [centroidLat, centroidLon],
        kgis_ward_id: Number(props.KGISWardID || wardNo || 0),
        kgis_ward_code: String(props.KGISWardCode || `GBA-${wardNo.padStart(3, '0')}`),
        centroid_lat: centroidLat,
        centroid_lon: centroidLon,
        min_lat: minLat,
        max_lat: maxLat,
        min_lon: minLon,
        max_lon: maxLon,
      },
      rings,
    });
  }

  cachedWards = list;
  return cachedWards;
}

export function lookupWardByCoords(lat: number, lon: number): WardMeta | null {
  const wards = getIndexedWards();
  if (!wards.length) return null;

  for (const w of wards) {
    const m = w.meta;
    if (lat < m.min_lat || lat > m.max_lat || lon < m.min_lon || lon > m.max_lon) {
      continue;
    }
    for (const ring of w.rings) {
      if (pointInRing(lon, lat, ring)) {
        return m;
      }
    }
  }

  // Fallback to closest ward centroid if point is on a border or slightly outside
  let best: WardMeta | null = null;
  let bestDist = Infinity;
  for (const w of wards) {
    const dLat = w.meta.centroid_lat - lat;
    const dLon = w.meta.centroid_lon - lon;
    const d = dLat * dLat + dLon * dLon;
    if (d < bestDist) {
      bestDist = d;
      best = w.meta;
    }
  }
  return best;
}

export function getWardByNo(wardNo: string): WardMeta | null {
  const target = String(wardNo || '').trim();
  const wards = getIndexedWards();
  return wards.find((w) => w.meta.ward_no === target)?.meta ?? null;
}
