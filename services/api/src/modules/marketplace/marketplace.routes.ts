import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { wrapAsync } from '../../utils/wrapAsync.js';
import { marketplaceController } from './marketplace.controller.js';
import { requireAdmin } from './marketplace.middleware.js';

/** Shop for a signed-in farmer. */
const router = Router();

router.get('/products', wrapAsync(marketplaceController.listProducts));
router.get('/products/:id', wrapAsync(marketplaceController.getProduct));
router.get('/payment/config', marketplaceController.paymentConfig);
router.post('/orders', wrapAsync(marketplaceController.createOrder));
router.post('/orders/verify', wrapAsync(marketplaceController.verifyPayment));
router.post('/orders/:id/dev-pay', wrapAsync(marketplaceController.devPay));
router.get('/orders', wrapAsync(marketplaceController.myOrders));

/** Public: the checkout needs the publishable key id, and nothing more. */
export const marketplacePublicRouter = Router();
marketplacePublicRouter.get('/config', marketplaceController.paymentConfig);

/** Admin: one password, then a short token. Mounted without farmer auth. */
export const marketplaceAdminRouter = Router();

const adminLoginLimiter = rateLimit({
  windowMs: 60_000,
  max: process.env.NODE_ENV === 'production' ? 5 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many sign-in attempts. Wait one minute.', code: 'RATE_LIMITED' },
});

marketplaceAdminRouter.post('/login', adminLoginLimiter, wrapAsync(marketplaceController.adminLogin));
marketplaceAdminRouter.get('/session', requireAdmin, marketplaceController.adminSession);
marketplaceAdminRouter.get('/products', requireAdmin, wrapAsync(marketplaceController.adminListProducts));
marketplaceAdminRouter.post('/products', requireAdmin, wrapAsync(marketplaceController.adminCreateProduct));
marketplaceAdminRouter.patch('/products/:id', requireAdmin, wrapAsync(marketplaceController.adminUpdateProduct));
marketplaceAdminRouter.delete('/products/:id', requireAdmin, wrapAsync(marketplaceController.adminDeleteProduct));
marketplaceAdminRouter.post('/seed-demo', requireAdmin, wrapAsync(marketplaceController.adminSeedDemo));
marketplaceAdminRouter.get('/orders', requireAdmin, wrapAsync(marketplaceController.adminOrders));

export default router;
