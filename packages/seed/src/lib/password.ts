import { randomBytes, scrypt } from 'node:crypto';

/**
 * Matches Better Auth's exact credential password hashing format
 * (`@better-auth/utils/password` scrypt parameters: N=16384, r=16, p=1, dkLen=64)
 * without importing `@org/auth` (which initializes BullMQ/Redis queues on load).
 */
const SCRYPT_CONFIG = {
  N: 16384,
  r: 16,
  p: 1,
  dkLen: 64,
} as const;

export function hashCredentialPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize('NFKC'),
      salt,
      SCRYPT_CONFIG.dkLen,
      {
        N: SCRYPT_CONFIG.N,
        r: SCRYPT_CONFIG.r,
        p: SCRYPT_CONFIG.p,
        maxmem: 128 * SCRYPT_CONFIG.N * SCRYPT_CONFIG.r * 2,
      },
      (err, derivedKey) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(`${salt}:${derivedKey.toString('hex')}`);
      },
    );
  });
}
