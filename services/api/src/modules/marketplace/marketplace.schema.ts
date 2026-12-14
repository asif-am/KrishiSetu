import { z } from 'zod';

/** The shop categories. One list, used by the form and by the validator. */
export const CATEGORIES = ['seeds', 'fertiliser', 'pesticide', 'tools', 'irrigation', 'feed'] as const;

export const productSchema = z.object({
  title: z.string().trim().min(2).max(120),
  category: z.enum(CATEGORIES),
  priceRupees: z.number().positive().max(1_000_000),
  unit: z.string().trim().max(24).optional().default('per unit'),
  description: z.string().trim().max(400).optional().default(''),
  stock: z.number().int().min(0).max(100_000).optional().default(10),
  active: z.boolean().optional().default(true),
});

export const productPatchSchema = productSchema.partial();

export const orderSchema = z.object({
  items: z
    .array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).max(100) }))
    .min(1)
    .max(20),
});

export const paymentVerifySchema = z.object({
  orderId: z.string().min(1),
  razorpay_order_id: z.string().optional(),
  razorpay_payment_id: z.string().optional(),
  razorpay_signature: z.string().optional(),
});

export const adminLoginSchema = z.object({ password: z.string().min(1).max(200) });
