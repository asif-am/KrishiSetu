import { z } from 'zod';

export const assistantLanguageSchema = z.enum(['en', 'hi']);
export const assistantModelSchema = z.enum(['local', 'hybrid', 'cloud']);

export const assistantMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant', 'model']).transform((role) => (role === 'model' ? 'assistant' : role)),
  content: z.string().trim().min(1).max(10000),
});

export const assistantImageSchema = z.object({
  mimeType: z.string().min(3).max(100),
  data: z.string().min(1).max(7_500_000),
  filename: z.string().trim().max(255).optional(),
});

/** Canonical assistant request. Legacy aliases are normalized at the route boundary. */
export const assistantRequestSchema = z.object({
  message: z.string().trim().min(1).max(8000),
  language: assistantLanguageSchema.optional(),
  inputMode: z.enum(['text', 'voice', 'image']).optional(),
  image: assistantImageSchema.optional(),
  farmId: z.string().max(120).optional(),
  fieldId: z.string().max(120).optional(),
  // The crop the farmer picked on screen. Answers focus on this crop.
  cropId: z.string().max(120).optional(),
  conversationId: z.string().max(255).optional(),
  conversation: z.array(assistantMessageSchema).max(30).optional(),
  preferredModel: assistantModelSchema.optional(),
  ownerId: z.string().max(120).optional(),
  farmContext: z.record(z.string(), z.any()).optional(),
  confirmAction: z.boolean().optional(),
});

export type AssistantRequest = z.infer<typeof assistantRequestSchema>;
