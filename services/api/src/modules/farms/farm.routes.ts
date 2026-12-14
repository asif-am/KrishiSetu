import { Router } from 'express';
import { wrapAsync } from '../../utils/wrapAsync.js';
import { farmController } from './farm.controller.js';

const router = Router();

router.get('/', wrapAsync(farmController.list));
router.get('/:id', wrapAsync(farmController.getById));
router.post('/', wrapAsync(farmController.create));
router.patch('/:id', wrapAsync(farmController.update));
router.delete('/:id', wrapAsync(farmController.remove));

export default router;
