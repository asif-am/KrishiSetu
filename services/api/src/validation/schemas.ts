import { z } from 'zod';

// ==========================================
// AUTH SCHEMAS
// ==========================================
export const loginSchema = z.object({
  phone: z.string().regex(/^\+?\d{10,15}$/, 'Phone number must be at least 10 digits'),
  pin: z.string().regex(/^\d{4,8}$/, 'PIN must be 4 to 8 digits'),
});

export const credentialsSchema = loginSchema.extend({
  name: z.string().max(120).optional(),
  village: z.string().max(120).optional(),
  district: z.string().max(120).optional(),
  state: z.string().max(120).optional(),
  landAreaAcres: z.number().nonnegative().optional(),
  primaryCrop: z.string().max(120).optional(),
  soilType: z.string().max(120).optional(),
  irrigationSource: z.string().max(120).optional(),
  preferredLanguage: z.string().max(10).optional(),
});

// Corners are [latitude, longitude]. The range check lives here so a bad
// coordinate fails at the door; shape checks (closed, no crossing) live in
// services/geoValidate.ts because they need real geometry, not just types.
const latLon = z.tuple([
  z.number().min(-90).max(90),
  z.number().min(-180).max(180),
]);
const polygonSchema = z.array(latLon).min(3).max(500);

// ==========================================
// FARM & FIELD SCHEMAS
// ==========================================
export const createFarmSchema = z.object({
  name: z.string().min(1, 'Farm name is required').max(120),
  ownerId: z.string().min(1).max(120).optional(),
  village: z.string().max(120).optional(),
  district: z.string().max(120).optional(),
  state: z.string().max(120).optional(),
  country: z.string().max(80).default('India'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  totalAreaAcres: z.number().positive().optional(),
  soilType: z.string().max(120).optional(),
  irrigationType: z.string().max(120).optional(),
  // Mapped outer boundary of the whole farm. Optional: a farmer may save
  // the farm first and draw the boundary later.
  boundary: polygonSchema.optional(),
  // Set by the server from the boundary. Accepted so create passes it on.
  perimeterMeters: z.number().nonnegative().optional(),
  // Kept so old clients still parse. The server ignores it: a preference
  // must not become a crop record with a guessed stage and season.
  primaryCrop: z.string().max(120).optional(),
  cropVariety: z.string().max(120).optional(),
});

export const updateFarmSchema = createFarmSchema.partial();

export const createFieldSchema = z.object({
  farmId: z.string().min(1, 'farmId is required'),
  name: z.string().min(1, 'Field name is required').max(120),
  areaAcres: z.number().positive('Area must be positive').optional(),
  soilType: z.string().max(120).optional(),
  irrigationType: z.string().max(120).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  polygon: polygonSchema.optional(),
  perimeterMeters: z.number().nonnegative().optional(),
});

export const updateFieldSchema = createFieldSchema.partial().omit({ farmId: true });

// ==========================================
// CROP SCHEMAS
// ==========================================
export const createCropSchema = z.object({
  farmId: z.string().optional(),
  fieldId: z.string().min(1, 'fieldId is required'),
  name: z.string().min(1, 'Crop name is required').max(120),
  variety: z.string().max(120).optional(),
  areaAcres: z.number().positive('Area must be positive').max(10000).optional(),
  season: z.string().max(60).optional(),
  stage: z.string().max(80).optional(),
  plantingDate: z.string().nullable().optional(),
  expectedHarvestDate: z.string().optional(),
  status: z.string().max(60).optional(),
});

export const updateCropSchema = createCropSchema.partial();

// ==========================================
// SOIL TEST SCHEMAS
// ==========================================
// At least one lab value is required, so an empty form cannot become the
// "latest test" and show a score.
export const soilTestSchema = z.object({
  farmId: z.string().optional(),
  fieldId: z.string().min(1, 'fieldId is required'),
  ph: z.number().min(0, 'pH cannot be negative').max(14, 'pH cannot exceed 14').optional(),
  n: z.number().nonnegative('Nitrogen cannot be negative').optional(),
  p: z.number().nonnegative('Phosphorus cannot be negative').optional(),
  k: z.number().nonnegative('Potassium cannot be negative').optional(),
  organicCarbon: z.number().min(0).max(100, 'Organic Carbon cannot exceed 100%').optional(),
  ec: z.number().nonnegative('Electrical conductivity cannot be negative').optional(),
  moisture: z.number().min(0).max(100, 'Moisture cannot exceed 100%').optional(),
  npkUnit: z.string().max(30).default('kg/ha').optional(),
  source: z.string().max(120).optional(),
  testedAt: z.string().optional(),
  notes: z.string().max(2000).optional(),
}).refine(
  (value) => [value.ph, value.n, value.p, value.k, value.organicCarbon, value.ec, value.moisture].some((entry) => entry !== undefined),
  { message: 'Enter at least one soil value (pH, N, P, K, organic carbon, EC or moisture).' },
);

export const fertilizerPrescriptionSchema = z.object({
  // Either crop is given, or fieldId points at an owned parcel that has a crop.
  crop: z.string().optional(),
  fieldId: z.string().optional(),
  acreage: z.number().positive('Acreage must be greater than 0').optional(),
  targetYieldQuintals: z.number().positive().optional(),
  nitrogenKgHa: z.number().nonnegative().optional(),
  phosphorusKgHa: z.number().nonnegative().optional(),
  potassiumKgHa: z.number().nonnegative().optional(),
  ph: z.number().min(0).max(14).optional(),
  organicCarbonPct: z.number().min(0).max(100).optional(),
  state: z.string().optional(),
});

// ==========================================
// COMMUNITY & POST SCHEMAS
// ==========================================
// Author fields are not trusted from the client. The server takes the name,
// village, state and avatar from the signed-in profile, and sets
// isAgronomist only for its own expert advisory. These fields stay in the
// schema so old clients still parse, but controllers ignore them.
export const createPostSchema = z.object({
  // Accepted for old clients, but the server files the post by topic itself
  // (services/classifyPost). A farmer never has to pick a category.
  category: z.enum(['pest', 'mandi', 'irrigation', 'general']).optional(),
  title: z.string().min(2, 'Title must be at least 2 characters').max(200),
  content: z.string().min(5, 'Content must be at least 5 characters').max(5000),
  crop: z.string().max(120).optional(),
  // A photo the farmer took (compressed data URL) or an http(s) image.
  // The cap keeps one post from filling the database; the client
  // compresses to about 1280px JPEG, well under this size.
  imageUrl: z
    .string()
    .max(2_000_000, 'Photo is too large. Please use a smaller photo.')
    .refine(
      (value) =>
        value.startsWith('data:image/') ||
        value.startsWith('http://') ||
        value.startsWith('https://'),
      'Photo must be an image.',
    )
    .optional(),
  leafCheck: z
    .object({
      crop: z.string().max(120).optional().default(''),
      disease: z.string().max(160).optional().default(''),
      confidence: z.number().finite().min(0).max(100).optional(),
      summary: z.string().max(600).optional().default(''),
      checkedAt: z.string().max(20).optional().default(''),
    })
    .optional(),
  language: z.string().max(10).optional(),
  authorName: z.string().max(120).optional(),
  authorVillage: z.string().max(120).optional(),
  authorState: z.string().max(120).optional(),
  authorAvatar: z.string().max(50).optional(),
});

export const createCommentSchema = z.object({
  content: z.string().min(1, 'Comment text cannot be empty').max(2000),
  authorName: z.string().max(120).optional(),
  authorAvatar: z.string().max(50).optional(),
  isAgronomist: z.boolean().optional(),
});

// ==========================================
// ASSISTANT & PATHOLOGY SCHEMAS
// ==========================================
export const assistantQuerySchema = z.object({
  message: z.string().min(1, 'Query message cannot be empty').max(3000),
  language: z.string().max(10).optional(),
  farmId: z.string().optional(),
  fieldId: z.string().optional(),
  crop: z.string().optional(),
  conversation: z.array(z.object({
    role: z.enum(['user', 'assistant', 'system']),
    content: z.string(),
  })).optional(),
});

export const pathologyDosageSchema = z.object({
  diseaseId: z.string().min(1, 'diseaseId is required'),
  acreage: z.number().positive('acreage must be positive'),
});

// ==========================================
// ACTIVITY & RECOMMENDATION SCHEMAS
// ==========================================
// ==========================================
// REMINDER SCHEMAS
// ==========================================
export const createReminderSchema = z.object({
  farmId: z.string().optional(),
  fieldId: z.string().optional(),
  cropId: z.string().optional(),
  title: z.string().trim().min(2, 'Reminder text is required').max(300),
  dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dueOn must be YYYY-MM-DD'),
  source: z.enum(['assistant', 'manual', 'alert']).optional(),
});

const reminderStatusSchema = z.object({ status: z.enum(['open', 'done']) });

export { reminderStatusSchema };

export const createActivitySchema = z.object({
  farmId: z.string().optional(),
  fieldId: z.string().optional(),
  cropId: z.string().optional(),
  type: z.string().max(60).optional().default('observation'),
  notes: z.string().max(2000).optional().default(''),
  quantity: z.number().nonnegative().optional(),
  unit: z.string().max(60).optional(),
  occurredOn: z.string().max(40).optional(),
}).refine((v) => Boolean(v.farmId || v.fieldId || v.cropId), {
  message: 'Give farmId, fieldId, or cropId.',
});

export const updateActivitySchema = z.object({
  type: z.string().max(60).optional(),
  notes: z.string().max(2000).optional(),
  quantity: z.number().nonnegative().optional(),
  unit: z.string().max(60).optional(),
  occurredOn: z.string().max(40).optional(),
});

export const feedbackSchema = z.object({
  status: z.enum(['applied', 'not_applicable', 'resolved', 'open']),
  note: z.string().max(1000).optional(),
});
