// A saved app lock for the lock specs: the same shape and hashing the old and new apps write in daily_log_lock_v1
// (PBKDF2-SHA-256, 150,000 rounds, 16-byte salt), made here so the specs can start already locked.
import { pbkdf2Sync } from 'node:crypto';

export const LOCK_KEY = 'daily_log_lock_v1';
export const PIN = '2580';

export function lockValue(pin = PIN, extra: Record<string, unknown> = {}): string {
  const salt = Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex');
  const hash = pbkdf2Sync(pin, salt, 150000, 32, 'sha256').toString('base64');
  return JSON.stringify({
    on: true,
    salt: salt.toString('base64'),
    hash,
    iter: 150000,
    bio: false,
    fails: 0,
    lockUntil: 0,
    level: 0,
    ...extra,
  });
}
