import { Router } from 'express';
import { wrapAsync } from '../../utils/wrapAsync.js';
import { notificationController } from './notification.controller.js';

const router = Router();

router.get('/', wrapAsync(notificationController.list));
router.post('/:id/read', wrapAsync(notificationController.markRead));
router.post('/:id/dismiss', wrapAsync(notificationController.dismiss));

export default router;
