import bcrypt from 'bcryptjs';
import { pool } from '../db/pool';
import { HttpError } from '../utils/asyncHandler';

export interface UserRecord {
  id: string;
  email: string;
  password_hash: string;
  created_at: Date;
}

const SALT_ROUNDS = 12;

export async function createUser(email: string, password: string): Promise<{ id: string; email: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await pool.query<UserRecord>('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
  if (existing.rowCount && existing.rowCount > 0) {
    throw new HttpError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const result = await pool.query<{ id: string; email: string }>(
    'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
    [normalizedEmail, passwordHash]
  );
  return result.rows[0];
}

export async function verifyCredentials(email: string, password: string): Promise<{ id: string; email: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const result = await pool.query<UserRecord>('SELECT * FROM users WHERE email = $1', [normalizedEmail]);
  const user = result.rows[0];
  if (!user) {
    throw new HttpError(401, 'Invalid email or password');
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    throw new HttpError(401, 'Invalid email or password');
  }

  return { id: user.id, email: user.email };
}
