// Server-side boundary checks for farms and parcels.
//
// The client draws corners. The client is not trusted to report the area,
// to stay inside the farm, or to keep parcels apart. All three checks run
// here, on the server, with one area formula (the spherical shoelace).
// Coordinates everywhere in this app are [latitude, longitude].

export type LatLon = [number, number];

const EARTH_R = 6371000;
const SQM_PER_ACRE = 4046.8564;
const DEG = Math.PI / 180;

export const round2 = (value: number) => Math.round(value * 100) / 100;

/** Close a ring: drop a repeated first point from the end. */
export function openRing(points: LatLon[]): LatLon[] {
  if (points.length < 2) return points;
  const first = points[0];
  const last = points[points.length - 1];
  if (first[0] === last[0] && first[1] === last[1]) return points.slice(0, -1);
  return points;
}

export function isValidPolygon(points: unknown): points is LatLon[] {
  if (!Array.isArray(points)) return false;
  const ring = openRing(points as LatLon[]);
  if (ring.length < 3 || ring.length > 500) return false;
  for (const [lat, lon] of ring) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
  }
  // No repeated corner, and no corner repeated later in the ring.
  const seen = new Set<string>();
  for (const [lat, lon] of ring) {
    const key = `${lat},${lon}`;
    if (seen.has(key)) return false;
    seen.add(key);
  }
  // No self-intersection: non-adjacent edges must not cross.
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (i === j) continue;
      // Adjacent edges share a corner; crossings there are normal.
      if (j === i + 1) continue;
      if (i === 0 && j === n - 1) continue;
      if (segmentsCross(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) return false;
    }
  }
  return true;
}

function orient(a: LatLon, b: LatLon, c: LatLon): number {
  return (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
}

function onSegment(a: LatLon, b: LatLon, p: LatLon): boolean {
  return (
    Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) &&
    Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1])
  );
}

function segmentsCross(p1: LatLon, p2: LatLon, p3: LatLon, p4: LatLon): boolean {
  const d1 = orient(p3, p4, p1);
  const d2 = orient(p3, p4, p2);
  const d3 = orient(p1, p2, p3);
  const d4 = orient(p1, p2, p4);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  if (d1 === 0 && onSegment(p3, p4, p1)) return true;
  if (d2 === 0 && onSegment(p3, p4, p2)) return true;
  if (d3 === 0 && onSegment(p1, p2, p3)) return true;
  if (d4 === 0 && onSegment(p1, p2, p4)) return true;
  return false;
}

/** Area + perimeter of a ring, by the spherical shoelace (matches the client). */
export function polygonStats(points: LatLon[]): { areaAcres: number; areaSqM: number; perimeterMeters: number } {
  const ring = openRing(points);
  if (ring.length < 3) return { areaAcres: 0, areaSqM: 0, perimeterMeters: 0 };
  let area = 0;
  let perimeter = 0;
  for (let i = 0; i < ring.length; i++) {
    const [lat1, lon1] = ring[i];
    const [lat2, lon2] = ring[(i + 1) % ring.length];
    perimeter += haversine(lat1, lon1, lat2, lon2);
    area += ((lon2 - lon1) * DEG) * (2 + Math.sin(lat1 * DEG) + Math.sin(lat2 * DEG));
  }
  const sqM = Math.abs((area * EARTH_R * EARTH_R) / 2);
  return {
    areaAcres: round2(sqM / SQM_PER_ACRE),
    areaSqM: Math.round(sqM),
    perimeterMeters: Math.round(perimeter),
  };
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * DEG;
  const dLon = (lon2 - lon1) * DEG;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * EARTH_R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Point in polygon. Points on the edge count as inside (shared edges are allowed). */
export function pointInPolygon(point: LatLon, ringInput: LatLon[]): boolean {
  const ring = openRing(ringInput);
  const [lat, lon] = point;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    // On an edge?
    const cross = (lon - a[1]) * (b[0] - a[0]) - (lat - a[0]) * (b[1] - a[1]);
    if (Math.abs(cross) < 1e-12 && onSegment(a, b, point)) return true;
  }
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][1];
    const yi = ring[i][0];
    const xj = ring[j][1];
    const yj = ring[j][0];
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Every corner of `inner` lies in `outer`, and no inner edge crosses an outer edge. */
export function polygonInside(inner: LatLon[], outer: LatLon[]): boolean {
  const innerRing = openRing(inner);
  const outerRing = openRing(outer);
  for (const point of innerRing) {
    if (!pointInPolygon(point, outerRing)) return false;
  }
  for (let i = 0; i < innerRing.length; i++) {
    const a = innerRing[i];
    const b = innerRing[(i + 1) % innerRing.length];
    for (let j = 0; j < outerRing.length; j++) {
      if (segmentsCrossProtruding(a, b, outerRing[j], outerRing[(j + 1) % outerRing.length])) return false;
    }
  }
  return true;
}

/**
 * True when a segment cuts through another segment at an interior point.
 * Touching at endpoints (a shared parcel edge) is allowed.
 */
function segmentsCrossProtruding(p1: LatLon, p2: LatLon, p3: LatLon, p4: LatLon): boolean {
  const d1 = orient(p3, p4, p1);
  const d2 = orient(p3, p4, p2);
  const d3 = orient(p1, p2, p3);
  const d4 = orient(p1, p2, p4);
  if (!(((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0)))) return false;
  // The crossing must not be a shared endpoint.
  const same = (a: LatLon, b: LatLon) => a[0] === b[0] && a[1] === b[1];
  return !(same(p1, p3) || same(p1, p4) || same(p2, p3) || same(p2, p4));
}

/** Centroid of a ring (area-weighted). Fallback label position when no centroid is stored. */
export function polygonCentroid(ringInput: LatLon[]): LatLon {
  const ring = openRing(ringInput);
  let cx = 0;
  let cy = 0;
  let signed = 0;
  for (let i = 0; i < ring.length; i++) {
    const [lat1, lon1] = ring[i];
    const [lat2, lon2] = ring[(i + 1) % ring.length];
    const f = lon1 * lat2 - lon2 * lat1;
    cx += (lon1 + lon2) * f;
    cy += (lat1 + lat2) * f;
    signed += f;
  }
  if (Math.abs(signed) < 1e-15) {
    const lat = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const lon = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    return [lat, lon];
  }
  return [cy / (3 * signed), cx / (3 * signed)];
}
