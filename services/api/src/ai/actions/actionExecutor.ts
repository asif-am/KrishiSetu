import { db } from '../../services/store.js';
import type { ProposedFarmAction } from '../types.js';

export interface FarmActionResult {
  executed: boolean;
  actionType: 'add_crop' | 'delete_crop' | 'add_field' | 'add_soil_test' | 'none';
  entityName?: string;
  details?: Record<string, unknown>;
  receiptMessage?: string;
  /** Set when the farmer must confirm before anything is written. */
  proposedAction?: ProposedFarmAction;
}

interface ActionOptions {
  farmId?: string;
  fieldId?: string;
  language?: string;
  intent?: string;
  ownerId?: string;
  /** True only when the farmer confirmed a previous proposal. */
  confirmed?: boolean;
}

const CROP_NAMES = [
  { en: 'Wheat', hi: 'गेहूं', syns: ['wheat', 'गेहूं', 'gehu', 'gehun'] },
  { en: 'Tomato', hi: 'टमाटर', syns: ['tomato', 'टमाटर', 'tamatar'] },
  { en: 'Mustard', hi: 'सरसों', syns: ['mustard', 'सरसों', 'sarson', 'sarso'] },
  { en: 'Potato', hi: 'आलू', syns: ['potato', 'आलू', 'aaloo', 'alu', 'aloo'] },
  { en: 'Cotton', hi: 'कपास', syns: ['cotton', 'कपास', 'kapas'] },
  { en: 'Chili', hi: 'मिर्च', syns: ['chili', 'chilli', 'मिर्च', 'mirch'] },
  { en: 'Onion', hi: 'प्याज', syns: ['onion', 'प्याज', 'pyaj'] },
  { en: 'Paddy / Rice', hi: 'धान', syns: ['rice', 'paddy', 'धान', 'chawal'] },
  { en: 'Maize', hi: 'मक्का', syns: ['maize', 'corn', 'मक्का', 'makka'] },
  { en: 'Soybean', hi: 'सोयाबीन', syns: ['soybean', 'soya', 'सोयाबीन'] },
] as const;

function matchCrop(lower: string) {
  return CROP_NAMES.find((c) => c.syns.some((s) => lower.includes(s)));
}

/** Read-only: detect what the farmer asked for. Never writes to the database. */
export function detectProposedAction(
  message: string,
  options?: ActionOptions,
): ProposedFarmAction | null {
  const intent = options?.intent;
  const mutationIntent = new Set(['farm_management', 'crop_advice', 'soil_analysis']);
  if (!options?.confirmed && !mutationIntent.has(intent ?? '')) return null;
  if (!options?.farmId) return null;

  const text = message.trim();
  const lower = text.toLowerCase();
  const isHindi = options?.language === 'hi' || /[\u0900-\u097F]/.test(text);
  const crop = matchCrop(lower);

  const plantKeywords = ['planted', 'sowed', 'sowing', 'add crop', 'have planted', 'बोया', 'बोई', 'लगाई', 'फसल जोड़ो', 'फसल लगाएं', 'रोपण किया', 'रोपाई'];
  const hasPlantIntent = plantKeywords.some((k) => lower.includes(k.toLowerCase()));
  if (hasPlantIntent && crop && !lower.includes('delete') && !lower.includes('हटा')) {
    const varietyMatch = text.match(/(?:variety|किस्म|var|hybrid)\s*[:\-]?\s*([A-Za-z0-9\-]+)/i);
    return {
      actionType: 'add_crop',
      label: isHindi ? `फसल जोड़ें: ${crop.hi}` : `Add crop: ${crop.en}`,
      payload: {
        cropName: isHindi ? crop.hi : crop.en,
        variety: varietyMatch?.[1] || 'Standard Local',
        farmId: options.farmId,
        fieldId: options.fieldId ?? '',
      },
    };
  }

  const deleteKeywords = ['delete crop', 'remove crop', 'crop removed', 'फसल हटा', 'फसल काट', 'डिलीट करो', 'हटा दो', 'काट ली'];
  const hasDeleteIntent = deleteKeywords.some((k) => lower.includes(k.toLowerCase()));
  if (hasDeleteIntent && crop) {
    return {
      actionType: 'delete_crop',
      label: isHindi ? `फसल हटाएं: ${crop.hi}` : `Remove crop: ${crop.en}`,
      payload: { cropName: isHindi ? crop.hi : crop.en, farmId: options.farmId, fieldId: options.fieldId ?? '' },
    };
  }

  const soilKeywords = ['soil test', 'मिट्टी जांच', 'मृदा जांच', 'npk', 'ph'];
  if (soilKeywords.some((k) => lower.includes(k))) {
    const phMatch = text.match(/ph\s*[:=\-]?\s*([0-9.]+)/i);
    if (phMatch) {
      const num = (re: RegExp) => { const m = text.match(re); return m ? parseFloat(m[1]) : null; };
      return {
        actionType: 'add_soil_test',
        label: isHindi ? 'मिट्टी जांच सहेजें' : 'Save soil test',
        payload: {
          ph: parseFloat(phMatch[1]) || 7.0,
          n: num(/(?:nitrogen|नाइट्रोजन)\s*[:=\-]?\s*([0-9.]+)/i),
          p: num(/(?:phosphorus|फास्फोरस)\s*[:=\-]?\s*([0-9.]+)/i),
          k: num(/(?:potash|potassium|पोटाश)\s*[:=\-]?\s*([0-9.]+)/i),
          farmId: options.farmId,
          fieldId: options.fieldId ?? '',
        },
      };
    }
  }

  return null;
}

/** Writes only after explicit farmer confirmation. Reports failure honestly. */
export async function executeConfirmedFarmAction(
  proposal: ProposedFarmAction,
  options?: { ownerId?: string; language?: string },
): Promise<FarmActionResult> {
  const isHindi = options?.language === 'hi';
  const type = proposal.actionType;
  const farmId = String(proposal.payload.farmId ?? '');
  const fieldId = String(proposal.payload.fieldId ?? '') || undefined;
  const ownerId = options?.ownerId;

  if (!db.connected() || !farmId || !ownerId) {
    return {
      executed: false, actionType: 'none',
      receiptMessage: isHindi
        ? '\n\n⚠️ बदलाव नहीं हुआ: लॉगिन या खेत की जानकारी उपलब्ध नहीं है।'
        : '\n\n⚠️ Not changed: sign-in or farm information is not available.',
    };
  }

  try {
    if (!(await db.farms.get(farmId, ownerId))) {
      return {
        executed: false, actionType: 'none',
        receiptMessage: isHindi
          ? '\n\n⚠️ बदलाव नहीं हुआ: यह खेत आपके खाते में नहीं मिला।'
          : '\n\n⚠️ Not changed: this farm was not found in your account.',
      };
    }
    if (fieldId && !(await db.fields.get(fieldId, ownerId))) {
      return {
        executed: false, actionType: 'none',
        receiptMessage: isHindi
          ? '\n\n⚠️ बदलाव नहीं हुआ: यह खेत का हिस्सा आपके खाते में नहीं मिला।'
          : '\n\n⚠️ Not changed: this field was not found in your account.',
      };
    }
  } catch (err) {
    console.warn('[ActionExecutor] Ownership check failed:', err);
    return {
      executed: false, actionType: 'none',
      receiptMessage: isHindi
        ? '\n\n⚠️ बदलाव नहीं हुआ: खाता जाँच में समस्या आई। कृपया फिर प्रयास करें।'
        : '\n\n⚠️ Not changed: account check failed. Please try again.',
    };
  }

  try {
    if (type === 'add_crop') {
      if (!fieldId) {
        return {
          executed: false, actionType: 'none',
          receiptMessage: isHindi
            ? '\n\n⚠️ बदलाव नहीं हुआ: फसल जोड़ने के लिए खेत का हिस्सा चुनें।'
            : '\n\n⚠️ Not changed: select a field before adding a crop.',
        };
      }
      const cropName = String(proposal.payload.cropName ?? '');
      const crop = await db.crops.create({
        farmId, fieldId, name: cropName,
        variety: String(proposal.payload.variety ?? 'Standard Local'),
        stage: 'sowing / vegetative', status: 'growing',
        plantingDate: new Date().toISOString().split('T')[0],
      });
      return {
        executed: true, actionType: 'add_crop', entityName: cropName, details: crop as Record<string, unknown>,
        receiptMessage: isHindi
          ? `\n\n✅ **[डेटाबेस अपडेट सफल]**: ${cropName} फसल आपके खेत रिकॉर्ड में जोड़ दी गई है।`
          : `\n\n✅ **[Database Updated]**: Added **${cropName}** to your active farm crops.`,
      };
    }

    if (type === 'delete_crop') {
      const cropName = String(proposal.payload.cropName ?? '');
      const crops = await db.crops.list(fieldId, farmId, ownerId);
      const target = crops.filter((c: Record<string, any>) => String(c.name).toLowerCase().includes(cropName.toLowerCase()));
      if (target.length === 0) {
        return {
          executed: false, actionType: 'none',
          receiptMessage: isHindi
            ? `\n\n⚠️ बदलाव नहीं हुआ: "${cropName}" नाम की सक्रिय फसल नहीं मिली।`
            : `\n\n⚠️ Not changed: no active "${cropName}" crop was found.`,
        };
      }
      for (const crop of target) await db.crops.remove(String(crop.id), ownerId);
      return {
        executed: true, actionType: 'delete_crop', entityName: cropName, details: { deleted: target.length },
        receiptMessage: isHindi
          ? `\n\n✅ **[डेटाबेस अपडेट सफल]**: ${cropName} फसल आपके रिकॉर्ड से हटा दी गई है।`
          : `\n\n✅ **[Database Updated]**: Removed **${cropName}** from your active farm records.`,
      };
    }

    if (type === 'add_soil_test') {
      if (!fieldId) {
        return {
          executed: false, actionType: 'none',
          receiptMessage: isHindi
            ? '\n\n⚠️ बदलाव नहीं हुआ: मिट्टी जांच के लिए खेत का हिस्सा चुनें।'
            : '\n\n⚠️ Not changed: select a field before saving a soil test.',
        };
      }
      const p = proposal.payload;
      const saved = await db.soil.create({
        farmId, fieldId,
        ph: Number(p.ph ?? 7),
        n: p.n == null ? undefined : Number(p.n),
        p: p.p == null ? undefined : Number(p.p),
        k: p.k == null ? undefined : Number(p.k),
        testedAt: new Date().toISOString(),
      });
      return {
        executed: true, actionType: 'add_soil_test', entityName: `Soil Test pH ${p.ph}`, details: saved as Record<string, unknown>,
        receiptMessage: isHindi
          ? `\n\n✅ **[मृदा जांच सहेजी गई]**: pH ${p.ph}, N ${p.n ?? '—'}, P ${p.p ?? '—'}, K ${p.k ?? '—'} दर्ज किया गया।`
          : `\n\n✅ **[Soil Test Saved]**: Recorded pH ${p.ph}, N ${p.n ?? 'not provided'}, P ${p.p ?? 'not provided'}, K ${p.k ?? 'not provided'}.`,
      };
    }
  } catch (err) {
    console.warn('[ActionExecutor] Confirmed action failed:', err);
    return {
      executed: false, actionType: 'none',
      receiptMessage: isHindi
        ? '\n\n⚠️ बदलाव नहीं हुआ: रिकॉर्ड सहेजते समय समस्या आई। कृपया फिर प्रयास करें।'
        : '\n\n⚠️ Not changed: saving failed. Please try again.',
    };
  }

  return { executed: false, actionType: 'none' };
}

/** Backwards-compatible entry point. Detection only; confirmation writes. */
export async function executeFarmActionFromMessage(
  message: string,
  options?: ActionOptions,
): Promise<FarmActionResult> {
  const proposal = detectProposedAction(message, options);
  if (!proposal) return { executed: false, actionType: 'none' };
  if (!options?.confirmed) {
    return {
      executed: false, actionType: 'none', proposedAction: proposal,
      receiptMessage: options?.language === 'hi' || /[\u0900-\u097F]/.test(message)
        ? '\n\nकृपया पुष्टि करें: ऊपर लिखे बदलाव को सहेजने के लिए "हाँ, सहेजें" बटन दबाएं। अभी कोई बदलाव नहीं हुआ है।'
        : '\n\nPlease confirm: tap "Yes, save it" to save the change above. Nothing has been changed yet.',
    };
  }
  const applied = proposalFromOptions(proposal, message, options);
  return executeConfirmedFarmAction(applied, { ownerId: options.ownerId, language: options.language });
}

function proposalFromOptions(proposal: ProposedFarmAction, _message: string, options?: ActionOptions): ProposedFarmAction {
  return { ...proposal, payload: { ...proposal.payload, farmId: proposal.payload.farmId || options?.farmId || '', fieldId: proposal.payload.fieldId || options?.fieldId || '' } };
}
