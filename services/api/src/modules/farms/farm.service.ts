import { ExpressError } from '../../utils/ExpressError.js';
import { isValidPolygon, openRing, polygonStats } from '../../services/geoValidate.js';

type Boundary = [number, number][];

/**
 * Boundary corners come from the farmer. Check the shape here, on the server,
 * and drop a repeated closing corner before saving.
 */
export function normaliseBoundary(boundary: Boundary, label = 'The farm boundary'): {
  boundary: Boundary;
  perimeterMeters: number;
  areaAcres: number;
} {
  if (!isValidPolygon(boundary)) {
    throw new ExpressError(400, `${label} is not a valid shape. Draw at least 3 corners without crossing lines.`, 'INVALID_BOUNDARY');
  }
  const ring = openRing(boundary) as Boundary;
  const stats = polygonStats(ring);
  return { boundary: ring, perimeterMeters: stats.perimeterMeters, areaAcres: stats.areaAcres };
}
