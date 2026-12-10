import { NextFunction, Request, Response } from 'express';
import { AUTH_COOKIE_NAME, verifyToken } from '../utils/jwt';

/**
 * Requires a valid JWT (from the httpOnly cookie or an Authorization bearer
 * header) and attaches the decoded user to req.user. Every route that reads
 * or writes user-owned data must sit behind this middleware so that one
 * user's documents, chunks and conversations are never reachable by another.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  const header = req.headers.authorization;
  const bearerToken = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  const token = cookieToken || bearerToken;

  if (!token) {
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }

  try {
    req.user = verifyToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}
