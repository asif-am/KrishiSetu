import { Router } from 'express';
import { wrapAsync } from '../../utils/wrapAsync.js';
import { activityController } from './activity.controller.js';

const router = Router();

router.get('/', wrapAsync(activityController.list));
router.get('/:id', wrapAsync(activityController.getById));
router.post('/', wrapAsync(activityController.create));
router.patch('/:id', wrapAsync(activityController.update));
router.delete('/:id', wrapAsync(activityController.remove));

export default router;
