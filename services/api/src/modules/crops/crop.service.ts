import { db } from '../../services/store.js';
import { ExpressError } from '../../utils/ExpressError.js';

/** A harvested crop no longer holds land. */
export function isDone(row: Record<string, any>): boolean {
  return ['harvested', 'completed', 'failed'].includes(String(row.status || '').toLowerCase());
}

/**
 * The same free-area rule the app shows must hold on the server too. Any
 * client can post a crop, so the check cannot live only in the form.
 * A parcel with its own size is the limit. Otherwise the farm is.
 */
export async function assertAreaFits(
  userId: string,
  field: Record<string, any>,
  areaAcres: number | undefined,
  ignoreCropId?: string,
): Promise<void> {
  const area = Number(areaAcres);
  if (!Number.isFinite(area) || area <= 0) return;
  const ownParcelArea = Number(field.areaAcres) || 0;
  const farm = await db.farms.get(String(field.farmId), userId);
  const limit = ownParcelArea || Number(farm?.totalAreaAcres) || 0;
  if (limit <= 0) return;

  const siblings = await db.crops.list(undefined, String(field.farmId), userId);
  const used = siblings
    .filter((row: Record<string, any>) => !ignoreCropId || String(row.id) !== String(ignoreCropId))
    .filter((row: Record<string, any>) => (ownParcelArea ? String(row.fieldId) === String(field.id) : true))
    .filter((row: Record<string, any>) => !isDone(row))
    .reduce((sum: number, row: Record<string, any>) => sum + (Number(row.areaAcres) || 0), 0);

  const free = Math.max(0, limit - used);
  if (area > free + 0.001) {
    throw new ExpressError(
      400,
      `Area is too big. Only ${free.toFixed(2)} acres are free in this ${ownParcelArea ? 'parcel' : 'farm'}.`,
      'AREA_EXCEEDED',
    );
  }
}

/**
 * Two open crops with the same name on one parcel confuse the farmer and the
 * assistant, so the server refuses the second one too.
 */
export async function assertNameFree(
  userId: string,
  fieldId: string,
  name: string | undefined,
  ignoreCropId?: string,
): Promise<void> {
  const clean = String(name || '').trim().toLowerCase();
  if (!clean) return;
  const siblings = await db.crops.list(fieldId, undefined, userId);
  const duplicate = siblings.find(
    (row: Record<string, any>) =>
      String(row.id) !== String(ignoreCropId || '') &&
      !isDone(row) &&
      String(row.name || '').trim().toLowerCase() === clean,
  );
  if (duplicate) {
    throw new ExpressError(409, `A crop named "${name}" is already on this parcel.`, 'DUPLICATE_CROP');
  }
}
