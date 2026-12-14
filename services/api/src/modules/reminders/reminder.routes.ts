import { Router } from 'express';
import { wrapAsync } from '../../utils/wrapAsync.js';
import { reminderController } from './reminder.controller.js';

const router = Router();

router.get('/', wrapAsync(reminderController.list));
router.post('/', wrapAsync(reminderController.create));
router.patch('/:id', wrapAsync(reminderController.update));
router.delete('/:id', wrapAsync(reminderController.remove));

export default router;
