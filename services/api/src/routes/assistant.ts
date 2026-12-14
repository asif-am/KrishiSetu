import { Router } from 'express';
import multer from 'multer';
import { assistantController } from '../controllers/assistantController.js';
import { wrapAsync } from '../utils/wrapAsync.js';

const upload = multer({
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    cb(allowed.includes(file.mimetype) ? null : new Error('Invalid image type. Only JPEG, PNG, and WebP are supported.') as any, allowed.includes(file.mimetype));
  },
});

const router = Router();

router.post(['/chat/stream', '/stream'], assistantController.chatStream);
router.post(['/chat', '/'], wrapAsync(assistantController.chat));
router.get(['/', '/notifications', '/alerts'], wrapAsync(assistantController.alerts));
router.get(['/status', '/health'], assistantController.status);
router.all(['/sync-knowledge', '/knowledge-sync'], wrapAsync(assistantController.syncKnowledgeHandler));
router.get(['/pathology/catalog', '/plant-pathology/catalog', '/catalog'], assistantController.pathologyCatalog);
router.post(['/pathology/diagnose', '/plant-pathology/diagnose', '/diagnose'], upload.single('image'), wrapAsync(assistantController.pathologyDiagnose));
router.post(['/pathology/dosage', '/plant-pathology/dosage', '/dosage'], assistantController.pathologyDosage);

export default router;
