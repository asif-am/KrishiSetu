import type { Request, Response } from 'express';
import { db } from '../../services/store.js';
import { ExpressError } from '../../utils/ExpressError.js';
import { DEMO_PRODUCTS } from './marketplace.data.js';
import {
  adminLoginSchema,
  orderSchema,
  paymentVerifySchema,
  productPatchSchema,
  productSchema,
} from './marketplace.schema.js';
import {
  ADMIN_TTL_SECONDS,
  adminPassword,
  checkAdminPassword,
  createGatewayOrder,
  newOrderNo,
  paymentSignatureMatches,
  priceCart,
  razorpayKeys,
  requireOwner,
} from './marketplace.service.js';

export const marketplaceController = {
  /** Products for the farmer shop. */
  async listProducts(req: Request, res: Response) {
    const products = await db.products.list({
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.json({ ok: true, count: products.length, products });
  },

  async getProduct(req: Request, res: Response) {
    const product = await db.products.get(String(req.params.id));
    if (!product) throw new ExpressError(404, 'Product not found', 'NOT_FOUND');
    res.json({ ok: true, product });
  },

  /** Payment mode for the checkout page. Never sends the secret. */
  paymentConfig(_req: Request, res: Response) {
    const keys = razorpayKeys();
    res.json({
      ok: true,
      provider: 'razorpay',
      enabled: Boolean(keys),
      mode: 'test',
      keyId: keys?.keyId || '',
      currency: 'INR',
    });
  },

  async createOrder(req: Request, res: Response) {
    const ownerId = requireOwner(req.auth?.userId);
    const data = orderSchema.parse(req.body);
    const { lines, amountRupees, amountPaise } = await priceCart(data.items);
    const no = newOrderNo();
    const keys = razorpayKeys();
    const razorpayOrderId = keys ? await createGatewayOrder(keys, amountPaise, no) : '';

    const order = await db.orders.create({
      orderNo: no,
      ownerId,
      items: lines,
      amountRupees,
      amountPaise,
      status: 'created',
      provider: 'razorpay',
      // No keys on this computer means the shop runs in development mode, and
      // the page says so. It never pretends a real payment happened.
      mode: keys ? 'test' : 'development',
      razorpayOrderId,
    });

    res.status(201).json({
      ok: true,
      order,
      amountPaise,
      currency: 'INR',
      keyId: keys?.keyId || '',
      razorpayOrderId,
      devMode: !keys,
    });
  },

  /** Razorpay sends back a signature; it must match the order and secret. */
  async verifyPayment(req: Request, res: Response) {
    const ownerId = requireOwner(req.auth?.userId);
    const body = paymentVerifySchema.parse(req.body);

    const order = await db.orders.get(body.orderId);
    if (!order || order.ownerId !== ownerId) throw new ExpressError(404, 'Order not found', 'NOT_FOUND');
    if (order.status === 'paid') {
      res.json({ ok: true, already: true, order });
      return;
    }

    const keys = razorpayKeys();
    if (!keys) throw new ExpressError(409, 'Online payment is not set up on this server yet.', 'PAYMENT_NOT_CONFIGURED');
    if (!body.razorpay_order_id || !body.razorpay_payment_id || !body.razorpay_signature) {
      throw new ExpressError(400, 'Payment details are incomplete.', 'BAD_REQUEST');
    }
    if (body.razorpay_order_id !== order.razorpayOrderId) {
      throw new ExpressError(400, 'Payment does not belong to this order.', 'PAYMENT_MISMATCH');
    }
    if (!paymentSignatureMatches(keys, body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature)) {
      await db.orders.setStatus(body.orderId, { status: 'failed', note: 'Signature did not match' });
      throw new ExpressError(400, 'Payment signature did not match.', 'PAYMENT_MISMATCH');
    }

    const paid = await db.orders.setStatus(body.orderId, {
      status: 'paid',
      razorpayPaymentId: body.razorpay_payment_id,
      paidAt: new Date(),
    });
    res.json({ ok: true, order: paid });
  },

  /** Development checkout: only while no Razorpay keys are set on the server. */
  async devPay(req: Request, res: Response) {
    const ownerId = requireOwner(req.auth?.userId);
    if (razorpayKeys()) {
      throw new ExpressError(409, 'Online payment is live here. Use the Razorpay checkout.', 'PAYMENT_LIVE');
    }
    const order = await db.orders.get(String(req.params.id));
    if (!order || order.ownerId !== ownerId) throw new ExpressError(404, 'Order not found', 'NOT_FOUND');
    if (order.status === 'paid') {
      res.json({ ok: true, already: true, order });
      return;
    }
    const paid = await db.orders.setStatus(String(order.id), {
      status: 'paid',
      razorpayPaymentId: `devpay_${Date.now()}`,
      paidAt: new Date(),
      note: 'Development checkout. No money moved.',
    });
    res.json({ ok: true, order: paid, devMode: true });
  },

  async myOrders(req: Request, res: Response) {
    const ownerId = requireOwner(req.auth?.userId);
    res.json({ ok: true, orders: await db.orders.listFor(ownerId) });
  },

  /* ----------------------------- admin ----------------------------- */

  async adminLogin(req: Request, res: Response) {
    const body = adminLoginSchema.parse(req.body);
    const token = checkAdminPassword(body.password);
    // The page tells the admin when the known development password is in use.
    res.json({
      ok: true,
      token,
      expiresInSeconds: ADMIN_TTL_SECONDS,
      ...(adminPassword() ? {} : { defaultPassword: true }),
    });
  },

  adminSession(req: Request, res: Response) {
    res.json({ ok: true, signedIn: Boolean(req.auth) });
  },

  async adminListProducts(_req: Request, res: Response) {
    const products = await db.products.list({ includeInactive: true });
    res.json({ ok: true, count: products.length, products });
  },

  async adminCreateProduct(req: Request, res: Response) {
    const data = productSchema.parse(req.body);
    const product = await db.products.create({ ...data, createdBy: 'admin' });
    res.status(201).json({ ok: true, product });
  },

  async adminUpdateProduct(req: Request, res: Response) {
    const data = productPatchSchema.parse(req.body);
    const product = await db.products.update(String(req.params.id), data);
    if (!product) throw new ExpressError(404, 'Product not found', 'NOT_FOUND');
    res.json({ ok: true, product });
  },

  async adminDeleteProduct(req: Request, res: Response) {
    if (!(await db.products.remove(String(req.params.id)))) {
      throw new ExpressError(404, 'Product not found', 'NOT_FOUND');
    }
    res.json({ ok: true, message: 'Product removed' });
  },

  /** Adds the starter catalogue once. Running it again adds nothing new. */
  async adminSeedDemo(_req: Request, res: Response) {
    const existing = await db.products.count({ demo: true });
    if (existing > 0) {
      res.json({ ok: true, inserted: 0, message: 'Demo products are already in the shop.' });
      return;
    }
    const rows = DEMO_PRODUCTS.map((p) => ({ ...p, demo: true, active: true, createdBy: 'admin' }));
    const inserted = await db.products.bulkInsert(rows);
    res.status(201).json({ ok: true, inserted, message: `${inserted} demo products added.` });
  },

  async adminOrders(_req: Request, res: Response) {
    res.json({ ok: true, orders: await db.orders.listAll() });
  },
};
