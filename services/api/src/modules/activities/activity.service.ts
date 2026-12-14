import { db } from '../../services/store.js';
import { ExpressError } from '../../utils/ExpressError.js';

/**
 * Resolve which farm an activity belongs to, and check the caller owns it.
 * A farm, a field or a crop can name the farm; the stored farm id is the
 * truth either way.
 */
export async function resolveFarmId(
  data: { farmId?: string; fieldId?: string; cropId?: string },
  userId: string,
): Promise<string> {
  if (data.farmId) {
    const farm = await db.farms.get(data.farmId, userId);
    if (!farm) throw new ExpressError(404, 'Farm not found or access denied', 'NOT_FOUND');
    return data.farmId;
  }
  if (data.fieldId) {
    const field = await db.fields.get(data.fieldId, userId);
    if (!field) throw new ExpressError(404, 'Field not found or access denied', 'NOT_FOUND');
    return String(field.farmId);
  }
  if (data.cropId) {
    const crop = await db.crops.get(data.cropId, userId);
    if (!crop) throw new ExpressError(404, 'Crop not found or access denied', 'NOT_FOUND');
    if (!crop.farmId) throw new ExpressError(400, 'Crop has no farm. Give farmId with the activity.', 'BAD_REQUEST');
    return String(crop.farmId);
  }
  throw new ExpressError(400, 'Give farmId, fieldId, or cropId.', 'BAD_REQUEST');
}
