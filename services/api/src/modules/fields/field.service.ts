import { db } from '../../services/store.js';
import { ExpressError } from '../../utils/ExpressError.js';
import {
  isValidPolygon,
  openRing,
  polygonStats,
  polygonInside,
  polygonCentroid,
  pointInPolygon,
  type LatLon,
} from '../../services/geoValidate.js';

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Parcel areas must add up to the farm total. */
async function farmParcels(farmId: string, ownerId?: string) {
  const farm = await db.farms.get(farmId, ownerId);
  const total = Number(farm?.totalAreaAcres ?? 0);
  const fields = total ? await db.fields.list(farmId, ownerId) : [];
  return { farm, total, fields: fields as Record<string, any>[] };
}

export async function assertParcelFits(params: {
  farmId: string;
  areaAcres: number;
  ownerId?: string;
  excludeFieldId?: string;
}) {
  const { farmId, areaAcres, ownerId, excludeFieldId } = params;
  const { total, fields } = await farmParcels(farmId, ownerId);
  if (!total) return;

  // A resized parcel frees its own current area, so only the other parcels count.
  const assigned = round2(
    fields
      .filter((field) => field.id !== excludeFieldId)
      .reduce((sum, field) => sum + Number(field.areaAcres ?? 0), 0),
  );
  const capacity = round2(total - assigned);

  if (round2(areaAcres) > capacity) {
    throw new ExpressError(
      400,
      `Parcel area ${areaAcres} acres does not fit. ${assigned} of ${total} acres are already assigned, so ${Math.max(0, capacity)} acres remain.`,
      'AREA_EXCEEDS_FARM',
    );
  }
}

/**
 * The parcel that a new farm gets holds the whole farm area. When a farmer draws
 * a real plot inside the farm, that default parcel shrinks so the parcels still
 * add up to the farm total.
 */
export function isDefaultParcel(field: Record<string, any>) {
  return /\u2014 Main Parcel$| - Main Parcel$/.test(String(field.name || ''));
}

/** Crops and soil tests held by a parcel. */
async function linkedRecordCounts(fieldId: string) {
  const [crops, soilTests] = await Promise.all([
    db.crops.countOnField(fieldId),
    db.soil.countOnField(fieldId),
  ]);
  return { crops, soilTests };
}

/** Block when a parcel still holds crops or soil tests, instead of deleting them in silence. */
export async function assertParcelEmpty(fieldId: string, fieldName: string) {
  const { crops, soilTests } = await linkedRecordCounts(fieldId);
  if (crops > 0 || soilTests > 0) {
    throw new ExpressError(
      409,
      `The parcel “${fieldName}” still holds ${crops} crop(s) and ${soilTests} soil test(s). ` +
        'Move or delete those records first.',
      'PARCEL_NOT_EMPTY',
    );
  }
}

export async function makeRoomForParcel(params: { farmId: string; areaAcres: number; ownerId?: string }) {
  const { farmId, areaAcres, ownerId } = params;
  const { total, fields } = await farmParcels(farmId, ownerId);
  if (!total) return null;

  const assigned = round2(fields.reduce((sum, field) => sum + Number(field.areaAcres ?? 0), 0));
  if (round2(assigned + areaAcres) <= total) return null;

  // The default parcel keeps whatever is left after the new parcel.
  const mainParcel = fields.find(isDefaultParcel);
  if (mainParcel) {
    const mainArea = round2(total - assigned + Number(mainParcel.areaAcres ?? 0) - areaAcres);
    if (mainArea > 0) {
      await db.fields.update(String(mainParcel.id), { areaAcres: mainArea }, ownerId);
      return null;
    }
    if (mainArea === 0) {
      // The new parcel fills the farm, so the default parcel is left empty.
      // Remove it only when it holds no records. If it holds crops or soil
      // tests, block with a clear error instead of losing or moving them in
      // silence.
      const mainParcelId = String(mainParcel.id);
      const { crops, soilTests } = await linkedRecordCounts(mainParcelId);
      if (crops > 0 || soilTests > 0) {
        throw new ExpressError(
          409,
          `This parcel fills the farm, but the Main Parcel still holds ${crops} crop(s) and ${soilTests} soil test(s). ` +
            'Move or delete those records first, or make the new parcel smaller.',
          'MAIN_PARCEL_NOT_EMPTY',
        );
      }
      return { emptyParcelId: mainParcelId };
    }
  }

  // No default parcel to shrink: report the same error the update path uses.
  await assertParcelFits({ farmId, areaAcres, ownerId });
  return null;
}

// ---------------------------------------------------------------------------
// Map boundary rules. The server is the authority: it recomputes the area
// from the corners, checks the parcel stays inside the farm boundary, and
// checks parcels do not overlap each other. A typed area on a parcel with a
// drawn boundary is never trusted.
// ---------------------------------------------------------------------------

function onEdge(point: LatLon, ring: LatLon[]): boolean {
  const [lat, lon] = point;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const cross = (lon - a[1]) * (b[0] - a[0]) - (lat - a[0]) * (b[1] - a[1]);
    if (
      Math.abs(cross) < 1e-12 &&
      Math.min(a[0], b[0]) <= lat && lat <= Math.max(a[0], b[0]) &&
      Math.min(a[1], b[1]) <= lon && lon <= Math.max(a[1], b[1])
    ) {
      return true;
    }
  }
  return false;
}

function segmentsCrossInterior(p1: LatLon, p2: LatLon, p3: LatLon, p4: LatLon): boolean {
  const orient = (a: LatLon, b: LatLon, c: LatLon) =>
    (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
  const d1 = orient(p3, p4, p1);
  const d2 = orient(p3, p4, p2);
  const d3 = orient(p1, p2, p3);
  const d4 = orient(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * True when two parcel polygons share land. Sharing an edge or a corner is
 * fine (neighbours do that). Crossing edges or a corner sitting strictly
 * inside the other parcel is an overlap.
 */
export function parcelsOverlap(a: LatLon[], b: LatLon[]): boolean {
  const ringA = openRing(a);
  const ringB = openRing(b);
  for (let i = 0; i < ringA.length; i++) {
    const a1 = ringA[i];
    const a2 = ringA[(i + 1) % ringA.length];
    for (let j = 0; j < ringB.length; j++) {
      if (segmentsCrossInterior(a1, a2, ringB[j], ringB[(j + 1) % ringB.length])) return true;
    }
  }
  for (const point of ringA) {
    if (pointInPolygon(point, ringB) && !onEdge(point, ringB)) return true;
  }
  for (const point of ringB) {
    if (pointInPolygon(point, ringA) && !onEdge(point, ringA)) return true;
  }
  return pointInPolygon(polygonCentroid(ringA), ringB) || pointInPolygon(polygonCentroid(ringB), ringA);
}

export function asRing(value: unknown): LatLon[] | null {
  if (!Array.isArray(value) || value.length < 3) return null;
  return value as LatLon[];
}

/**
 * Validate a drawn parcel boundary against its farm and sibling parcels.
 * Returns the server-computed area and perimeter.
 */
export async function assertBoundaryOk(params: {
  farmId: string;
  polygon: LatLon[];
  ownerId?: string;
  excludeFieldId?: string;
  parcelName?: string;
}) {
  const { farmId, polygon, ownerId, excludeFieldId, parcelName } = params;
  if (!isValidPolygon(polygon)) {
    throw new ExpressError(
      400,
      'This boundary is not a valid shape. Draw at least 3 corners and do not cross the lines.',
      'INVALID_BOUNDARY',
    );
  }
  const ring = openRing(polygon);
  const stats = polygonStats(ring);
  if (stats.areaAcres <= 0) {
    throw new ExpressError(400, 'This boundary has no area. Move the corners apart.', 'INVALID_BOUNDARY');
  }

  const { farm, fields } = await farmParcels(farmId, ownerId);

  const farmBoundary = asRing(farm?.boundary);
  if (farmBoundary && !polygonInside(ring, farmBoundary)) {
    throw new ExpressError(
      400,
      'This parcel goes outside your farm boundary. Move the corners inside the farm line.',
      'PARCEL_OUTSIDE_FARM',
    );
  }

  for (const sibling of fields) {
    if (excludeFieldId && String(sibling.id) === excludeFieldId) continue;
    const siblingRing = asRing(sibling.polygon);
    if (!siblingRing) continue;
    // The default parcel carries the whole-farm outline until real parcels
    // exist. Drawing a real parcel over it is the normal first step, not an
    // overlap. Only named parcels conflict with each other.
    if (isDefaultParcel(sibling)) continue;
    if (parcelsOverlap(ring, siblingRing)) {
      throw new ExpressError(
        409,
        `This parcel overlaps “${sibling.name}”. Parcels can touch at an edge, but they cannot share land.`,
        'PARCEL_OVERLAP',
      );
    }
  }

  return { ring, stats, label: parcelName };
}
