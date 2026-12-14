import crypto from 'node:crypto';
import { db } from '../../services/store.js';
import { createAuthToken, timingSafeSecretMatch } from '../../middleware/auth.js';
import { ExpressError } from '../../utils/ExpressError.js';

/** The admin is not a farmer account: one password, one short-lived token. */
export const ADMIN_PRINCIPAL = 'admin:market';
export const ADMIN_TTL_SECONDS = 8 * 60 * 60;
/** Razorpay refuses anything under one rupee. */
export const MIN_AMOUNT_PAISE = 100;

/** Password from the server settings, or null when this server has none. */
export function adminPassword(): string | null {
  return process.env.ADMIN_PASSWORD?.trim() || null;
}

export function isDev(): boolean {
  return process.env.NODE_ENV !== 'production';
}

/** Payment keys, or null when this server has no keys (development shop). */
export function razorpayKeys(): { keyId: string; keySecret: string } | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  return keyId && keySecret ? { keyId, keySecret } : null;
}

export function newOrderNo(): string {
  return `ORD-${Date.now().toString(36).toUpperCase()}`;
}

export function adminToken(): string {
  return createAuthToken(ADMIN_PRINCIPAL, ADMIN_TTL_SECONDS);
}

/** Check the admin password and answer a token. Never sends the password back. */
export function checkAdminPassword(password: string): string {
  const expected = adminPassword();
  if (!expected) {
    if (!isDev()) {
      throw new ExpressError(503, 'Admin login is not set up on this server. Set ADMIN_PASSWORD.', 'ADMIN_NOT_CONFIGURED');
    }
    // A development machine with no password set uses one known password,
    // and the page says so. Production never reaches this branch.
    if (password !== 'admin1234') throw new ExpressError(401, 'Wrong password.', 'ADMIN_BAD_LOGIN');
    return adminToken();
  }
  if (!timingSafeSecretMatch(password, expected)) {
    throw new ExpressError(401, 'Wrong password.', 'ADMIN_BAD_LOGIN');
  }
  return adminToken();
}

export interface OrderLine {
  productId: string;
  title: string;
  quantity: number;
  priceRupees: number;
}

/**
 * Price the cart from the stored products. The client never sets the total,
 * and a cart line that is no longer for sale stops the order.
 */
export async function priceCart(items: Array<{ productId: string; quantity: number }>): Promise<{
  lines: OrderLine[];
  amountRupees: number;
  amountPaise: number;
}> {
  const lines: OrderLine[] = [];
  for (const line of items) {
    const product = await db.products.get(line.productId);
    if (!product || product.active === false) {
      throw new ExpressError(400, `A product in the cart is no longer for sale: ${line.productId}`, 'PRODUCT_UNAVAILABLE');
    }
    if (Number(product.stock) > 0 && line.quantity > Number(product.stock)) {
      throw new ExpressError(400, `Only ${product.stock} left of ${product.title}`, 'OUT_OF_STOCK');
    }
    lines.push({
      productId: String(product.id),
      title: product.title,
      quantity: line.quantity,
      priceRupees: Number(product.priceRupees),
    });
  }

  const amountRupees = lines.reduce((sum, line) => sum + line.priceRupees * line.quantity, 0);
  const amountPaise = Math.round(amountRupees * 100);
  if (amountPaise < MIN_AMOUNT_PAISE) {
    throw new ExpressError(400, 'The order total must be at least ₹1.', 'AMOUNT_TOO_SMALL');
  }
  return { lines, amountRupees, amountPaise };
}

/** Create the matching order at Razorpay. The secret never leaves this call. */
export async function createGatewayOrder(
  keys: { keyId: string; keySecret: string },
  amountPaise: number,
  receipt: string,
): Promise<string> {
  const auth = Buffer.from(`${keys.keyId}:${keys.keySecret}`).toString('base64');
  const reply = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Basic ${auth}` },
    body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt, notes: { orderNo: receipt } }),
  });
  const body = (await reply.json().catch(() => ({}))) as { id?: string; error?: { description?: string } };
  if (!reply.ok || !body.id) {
    throw new ExpressError(502, body.error?.description || 'Razorpay did not accept the order.', 'PAYMENT_GATEWAY_ERROR');
  }
  return body.id;
}

/** Razorpay signs `<order>|<payment>` with the secret. Same value or no payment. */
export function paymentSignatureMatches(keys: { keySecret: string }, orderId: string, paymentId: string, signature: string): boolean {
  const expected = crypto.createHmac('sha256', keys.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  return timingSafeSecretMatch(signature, expected);
}

export function requireOwner(userId?: string): string {
  if (!userId) throw new ExpressError(401, 'Sign in required', 'UNAUTHORIZED');
  return userId;
}
