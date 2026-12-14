import { Router } from 'express';
import { communityController } from '../controllers/communityController.js';
import { requireAuth, requireAdminSecret } from '../middleware/auth.js';
import { wrapAsync } from '../utils/wrapAsync.js';

const router = Router();

router.get(['/', '/posts'], communityController.list);
router.get(['/:id', '/posts/:id'], communityController.getById);
router.post(['/', '/posts'], communityController.create);
router.delete(['/:id', '/posts/:id'], communityController.remove);
router.post(['/:id/comments', '/posts/:id/comments'], communityController.addComment);
router.delete(['/:postId/comments/:commentId', '/posts/:postId/comments/:commentId'], communityController.removeComment);
router.post(['/:id/like', '/posts/:id/like'], communityController.toggleLike);
router.post(['/:id/save', '/posts/:id/save'], communityController.toggleSave);
router.post(['/:id/share', '/posts/:id/share'], communityController.share);
router.post(['/:id/ai-advisory', '/posts/:id/ai-advisory'], requireAuth, wrapAsync(communityController.aiAdvisory));
router.post('/purge-comments', requireAdminSecret, communityController.purgeComments);

export default router;
