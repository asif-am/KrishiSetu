import { Router } from 'express';
import { pushController } from '../controllers/pushController.js';

const router = Router();

router.get('/vapid-public-key', pushController.vapidKey);
router.post('/subscribe/web', pushController.subscribeWeb);
router.post('/subscribe/android', pushController.subscribeAndroid);
router.delete('/subscriptions/:id', pushController.unsubscribe);

export default router;

