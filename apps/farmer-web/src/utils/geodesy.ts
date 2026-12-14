/**
 * Geodesy & GIS Geometry Utilities for Farm Parcel & Boundary Calculations.
 * Grounded in spherical trigonometry (Haversine formula & Spherical Shoelace).
 */

/**
 * Geodesic distance between two GPS coordinates in meters (Haversine formula).
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Spherical Shoelace Formula for geodesic polygon area in square meters and acres.
 */
export function calculateGeodesicPolygonAreaAcres(points: [number, number][]): {
  areaAcres: number;
  areaSqM: number;
  perimeterMeters: number;
} {
  if (points.length < 3) return { areaAcres: 0, areaSqM: 0, perimeterMeters: 0 };

  const R = 6371000; // Earth radius in meters
  let area = 0;
  let perimeter = 0;

  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];

    // Perimeter segment
    perimeter += haversineDistanceMeters(p1[0], p1[1], p2[0], p2[1]);

    // Spherical excess area
    const p1Lat = (p1[0] * Math.PI) / 180;
    const p1Lon = (p1[1] * Math.PI) / 180;
    const p2Lat = (p2[0] * Math.PI) / 180;
    const p2Lon = (p2[1] * Math.PI) / 180;
    area += (p2Lon - p1Lon) * (2 + Math.sin(p1Lat) + Math.sin(p2Lat));
  }

  area = Math.abs((area * R * R) / 2.0);
  const areaAcres = Math.round((area / 4046.8564) * 100) / 100; // 1 acre = 4046.86 m2

  return {
    areaAcres,
    areaSqM: Math.round(area),
    perimeterMeters: Math.round(perimeter),
  };
}

/**
 * Soil Type Color Palette for map polygon strokes and fills.
 */
export function getSoilColor(soilType?: string): { stroke: string; fill: string; name: string } {
  const s = (soilType || '').toLowerCase();
  if (s.includes('clay') || s.includes('black')) {
    return { stroke: '#92400e', fill: '#d97706', name: 'Clay/Black Soil' };
  }
  if (s.includes('sand') || s.includes('red')) {
    return { stroke: '#c2410c', fill: '#ea580c', name: 'Sandy/Red Soil' };
  }
  if (s.includes('silt')) {
    return { stroke: '#1d4ed8', fill: '#3b82f6', name: 'Silt/Riverbed' };
  }
  return { stroke: '#047857', fill: '#10b981', name: 'Alluvial/Loam' };
}

// ---------------------------------------------------------------------------
// Boundary editing helpers. The server checks the same rules; these mirror
// them so the farmer sees the problem on the map before saving.
// ---------------------------------------------------------------------------

export type LatLon = [number, number];

/** Drop a repeated first point from the end of a ring. */
export function openRingGeo(points: LatLon[]): LatLon[] {
  if (points.length < 2) return points;
  const first = points[0];
  const last = points[points.length - 1];
  if (first[0] === last[0] && first[1] === last[1]) return points.slice(0, -1);
  return points;
}

function orientGeo(a: LatLon, b: LatLon, c: LatLon): number {
  return (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
}

/** True when the two segments cross at an interior point of both. */
function segmentsCrossGeo(p1: LatLon, p2: LatLon, p3: LatLon, p4: LatLon): boolean {
  const d1 = orientGeo(p3, p4, p1);
  const d2 = orientGeo(p3, p4, p2);
  const d3 = orientGeo(p1, p2, p3);
  const d4 = orientGeo(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** True when at least one point lies outside the outer ring (edge counts as in). */
export function polygonOutsideGeo(points: LatLon[], outer: LatLon[]): boolean {
  const ring = openRingGeo(outer);
  if (ring.length < 3) return false;
  return points.some((point) => !pointInPolygonGeo(point, ring));
}

/** Point inside a ring? A point on the edge counts as inside. */
export function pointInPolygonGeo(point: LatLon, ringInput: LatLon[]): boolean {
  const ring = openRingGeo(ringInput);
  const [lat, lon] = point;
  const onSeg = (a: LatLon, b: LatLon) => {
    const cross = (lon - a[1]) * (b[0] - a[0]) - (lat - a[0]) * (b[1] - a[1]);
    return (
      Math.abs(cross) < 1e-12 &&
      Math.min(a[0], b[0]) <= lat && lat <= Math.max(a[0], b[0]) &&
      Math.min(a[1], b[1]) <= lon && lon <= Math.max(a[1], b[1])
    );
  };
  for (let i = 0; i < ring.length; i++) {
    if (onSeg(ring[i], ring[(i + 1) % ring.length])) return true;
  }
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][1];
    const yi = ring[i][0];
    const xj = ring[j][1];
    const yj = ring[j][0];
    const hit = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

/**
 * True when two parcel polygons share land. A shared edge or corner is fine;
 * crossing edges, or a strictly-inside corner, is an overlap.
 */
export function polygonsOverlapGeo(a: LatLon[], b: LatLon[]): boolean {
  const ringA = openRingGeo(a);
  const ringB = openRingGeo(b);
  if (ringA.length < 3 || ringB.length < 3) return false;
  for (let i = 0; i < ringA.length; i++) {
    for (let j = 0; j < ringB.length; j++) {
      if (segmentsCrossGeo(ringA[i], ringA[(i + 1) % ringA.length], ringB[j], ringB[(j + 1) % ringB.length])) return true;
    }
  }
  const onEdge = (point: LatLon, ring: LatLon[]) => {
    const [lat, lon] = point;
    return ring.some((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const cross = (lon - p[1]) * (q[0] - p[0]) - (lat - p[0]) * (q[1] - p[1]);
      return Math.abs(cross) < 1e-12 && Math.min(p[0], q[0]) <= lat && lat <= Math.max(p[0], q[0]) && Math.min(p[1], q[1]) <= lon && lon <= Math.max(p[1], q[1]);
    });
  };
  if (ringA.some((p) => pointInPolygonGeo(p, ringB) && !onEdge(p, ringB))) return true;
  if (ringB.some((p) => pointInPolygonGeo(p, ringA) && !onEdge(p, ringA))) return true;
  return false;
}

/** True when the ring crosses itself. Used live while drawing. */
export function polygonSelfCrossGeo(points: LatLon[]): boolean {
  const ring = openRingGeo(points);
  const n = ring.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1) continue;
      if (i === 0 && j === n - 1) continue;
      if (segmentsCrossGeo(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) return true;
    }
  }
  return false;
}

/** Area-weighted centroid. Falls back to the mean of corners for a bad ring. */
export function polygonCentroidGeo(points: LatLon[]): LatLon {
  const ring = openRingGeo(points);
  if (ring.length === 0) return [0, 0];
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
    return [
      ring.reduce((s, p) => s + p[0], 0) / ring.length,
      ring.reduce((s, p) => s + p[1], 0) / ring.length,
    ];
  }
  return [cy / (3 * signed), cx / (3 * signed)];
}
