import { Router } from 'express';
import { wrapAsync } from '../../utils/wrapAsync.js';
import { fieldController } from './field.controller.js';

const router = Router();

router.get('/', wrapAsync(fieldController.list));
router.post('/', wrapAsync(fieldController.create));
router.get('/geojson', fieldController.geojson);
router.patch('/:id', wrapAsync(fieldController.update));
router.delete('/:id', wrapAsync(fieldController.remove));

export default router;
