import { Router } from 'express';
import { wrapAsync } from '../../utils/wrapAsync.js';
import { cropController } from './crop.controller.js';

const router = Router();

router.get('/', wrapAsync(cropController.list));
router.get('/:id', wrapAsync(cropController.getById));
router.post('/', wrapAsync(cropController.create));
router.patch('/:id', wrapAsync(cropController.update));
router.delete('/:id', wrapAsync(cropController.remove));

export default router;
