import { Router } from 'express';
import { wrapAsync } from '../../utils/wrapAsync.js';
import { recommendationController } from './recommendation.controller.js';

const router = Router();

router.get('/', wrapAsync(recommendationController.list));
router.get('/:id', wrapAsync(recommendationController.getById));
router.post('/:id/feedback', wrapAsync(recommendationController.feedback));

export default router;
