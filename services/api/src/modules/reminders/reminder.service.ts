import { db } from '../../services/store.js';

/**
 * A reminder always belongs to a farm, so the Farm page can list it. When the
 * client sends only a field, the farm comes from that field.
 */
export async function farmIdForReminder(
  data: { farmId?: string; fieldId?: string },
  userId: string,
): Promise<string | undefined> {
  if (data.farmId || !data.fieldId) return data.farmId;
  const field = await db.fields.get(data.fieldId, userId);
  return field ? String(field.farmId) : undefined;
}
