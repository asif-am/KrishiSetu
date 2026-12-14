import { Router } from 'express';
import { wrapAsync } from '../../utils/wrapAsync.js';
import { soilController } from './soil.controller.js';

const router = Router();

router.get('/', wrapAsync(soilController.list));
router.get('/latest/:fieldId', wrapAsync(soilController.latestByField));
router.post('/analyze', soilController.analyze);
router.get('/fertilizer-crops', soilController.fertilizerCrops);
router.post('/fertilizer-prescription', wrapAsync(soilController.fertilizerPrescription));
router.post('/ocr', wrapAsync(soilController.ocr));
router.get('/:id/analysis', wrapAsync(soilController.analyzeById));
router.get('/:id', wrapAsync(soilController.getById));
router.post('/', wrapAsync(soilController.create));
router.delete('/:id', wrapAsync(soilController.remove));

export default router;
