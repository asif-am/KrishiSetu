import { db } from '../../services/store.js';
import type { FarmContext } from '../types.js';

const EMPTY: FarmContext = { farm: null, fields: [], crops: [], soilTests: [], activities: [], openRecommendations: [] };

/** Load the farm, its fields, crops and soil tests for the assistant prompt. */
export async function getFarmContext(farmId?: string, fieldId?: string, ownerId?: string): Promise<FarmContext> {
  // Alerts and chat used to call this with no owner. The data layer then
  // returned any farmer's farm. Every read now needs the signed-in owner.
  if (!ownerId) return { ...EMPTY };

  // The field and the farm are read together, not one after the other.
  const [field, farmById] = await Promise.all([
    fieldId ? db.fields.get(fieldId, ownerId) : Promise.resolve(null),
    farmId ? db.farms.get(String(farmId), ownerId) : Promise.resolve(null),
  ]);
  let resolvedFarmId = farmById?.id ? String(farmById.id) : field ? String(field.farmId) : undefined;

  // One farm read, never two: chat often sends no farmId, so the newest farm
  // of the caller is used. The owner check above still applies.
  let farm = farmById;
  if (!farm) {
    const farms = await db.farms.list(ownerId);
    farm = farms[0] ?? null;
    resolvedFarmId = farm?.id ? String(farm.id) : undefined;
  }
  if (!farm || !resolvedFarmId) return { ...EMPTY };

  const [fields, crops, soilTests, activities, openRecommendations] = await Promise.all([
    db.fields.list(String(resolvedFarmId), ownerId),
    db.crops.list(undefined, String(resolvedFarmId), ownerId),
    db.soil.list(undefined, String(resolvedFarmId), ownerId),
    db.activities.list(String(resolvedFarmId), undefined, ownerId, 12),
    db.recommendations.listOpen(String(resolvedFarmId), ownerId, 5),
  ]);

  return { farm, fields, crops, soilTests, activities, openRecommendations } as FarmContext;
}

