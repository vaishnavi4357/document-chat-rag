import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { createUser, verifyCredentials } from '../services/authService';
import { AUTH_COOKIE_NAME, signToken } from '../utils/jwt';
import { asyncHandler, HttpError } from '../utils/asyncHandler';
import { requireAuth } from '../middleware/auth';

const router = Router();

const credentialsSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

function setAuthCookie(res: import('express').Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

router.post(
  '/signup',
  asyncHandler(async (req, res) => {
    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.errors[0]?.message ?? 'Invalid input');
    }
    const user = await createUser(parsed.data.email, parsed.data.password);
    const token = signToken({ sub: user.id, email: user.email });
    setAuthCookie(res, token);
    // The token is also returned in the body (not just the httpOnly cookie)
    // so the frontend can send it as an Authorization header. This keeps
    // auth working when frontend and backend are deployed on different
    // domains, where cross-site cookies are often blocked by the browser.
    res.status(201).json({ user, token });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.errors[0]?.message ?? 'Invalid input');
    }
    const user = await verifyCredentials(parsed.data.email, parsed.data.password);
    const token = signToken({ sub: user.id, email: user.email });
    setAuthCookie(res, token);
    res.status(200).json({ user, token });
  })
);

router.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  res.status(204).send();
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: { id: req.user!.sub, email: req.user!.email } });
});

export default router;
