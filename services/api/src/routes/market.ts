import { Router } from 'express';
import { marketController } from '../controllers/marketController.js';
import { wrapAsync } from '../utils/wrapAsync.js';

const router = Router();

router.get('/locations', marketController.locations);
router.get('/variation-factors', marketController.variationFactors);
router.get('/msp', marketController.msp);
router.get('/summary', marketController.summary);
router.post('/webhook', marketController.webhook);
router.get('/price-alerts', wrapAsync(marketController.listPriceAlerts));
router.post('/price-alerts', wrapAsync(marketController.createPriceAlert));
router.post('/price-alerts/:id/status', wrapAsync(marketController.setPriceAlertStatus));
router.get('/', wrapAsync(marketController.list));

export default router;
