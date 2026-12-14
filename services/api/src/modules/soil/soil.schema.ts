import { z } from 'zod';

export const soilAnalysisSchema = z.object({
  ph: z.number().min(0).max(14).optional(),
  n: z.number().min(0).optional(),
  p: z.number().min(0).optional(),
  k: z.number().min(0).optional(),
  organicCarbon: z.number().min(0).optional(),
  ec: z.number().min(0).optional(),
  moisture: z.number().min(0).max(100).optional(),
});

export const soilOcrSchema = z.object({ image: z.string().min(10), mimeType: z.string().optional() });
