import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authController } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { wrapAsync } from '../utils/wrapAsync.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 60_000,
  max: process.env.NODE_ENV === 'production' ? 5 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again after 1 minute.', code: 'RATE_LIMITED' },
});

const registerLimiter = rateLimit({
  windowMs: 60_000,
  max: process.env.NODE_ENV === 'production' ? 3 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many registration attempts. Please try again after 1 minute.', code: 'RATE_LIMITED' },
});

router.post('/register', registerLimiter, wrapAsync(authController.register));
router.post('/login', loginLimiter, wrapAsync(authController.login));
router.get('/google/status', authController.googleStatus);
router.get('/google', authController.googleStart);
router.get('/google/callback', wrapAsync(authController.googleCallback));
router.post('/clerk-sync', requireAuth, wrapAsync(authController.clerkSync));
router.get('/me', requireAuth, wrapAsync(authController.me));
router.post('/logout', authController.logout);
router.put('/profile', wrapAsync(authController.updateProfile));
router.get('/session', authController.session);

export default router;
