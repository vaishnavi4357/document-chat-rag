import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../utils/asyncHandler';
import { answerQuestion, getConversationMessages, listConversations } from '../services/chatService';

const router = Router();

router.use(requireAuth);

const chatSchema = z.object({
  conversationId: z.string().uuid().optional(),
  message: z.string().min(1, 'Message must not be empty').max(4000, 'Message is too long'),
});

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.errors[0]?.message ?? 'Invalid input');
    }
    const result = await answerQuestion(req.user!.sub, parsed.data.conversationId, parsed.data.message);
    res.json(result);
  })
);

router.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    const conversations = await listConversations(req.user!.sub);
    res.json({ conversations });
  })
);

router.get(
  '/conversations/:id/messages',
  asyncHandler(async (req, res) => {
    const messages = await getConversationMessages(req.user!.sub, req.params.id);
    res.json({ messages });
  })
);

export default router;
