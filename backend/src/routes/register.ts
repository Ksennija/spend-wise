import bcrypt from 'bcrypt';
import { Router } from 'express';
import { normalizeEmail } from '../domain/auth/normalizeEmail.js';
import { validateRegistration } from '../domain/auth/validateRegistration.js';
import { BCRYPT_SALT_ROUNDS } from '../domain/auth/passwordHashing.js';
import { createUser, isEmailTaken } from '../db/userRepository.js';

const VALIDATION_RESPONSES = {
  'invalid-email': { code: 'invalid-email', message: 'Invalid email' },
  'invalid-password': { code: 'invalid-password', message: 'Invalid password' },
} as const;

const EMAIL_TAKEN_RESPONSE = { code: 'email-taken', message: 'Email already registered' };

export function registerRoutes(): Router {
  const router = Router();

  router.post('/api/register', async (req, res) => {
    try {
      const { email, password } = req.body ?? {};

      const validationError = validateRegistration(email, password);
      if (validationError) {
        res.status(400).json(VALIDATION_RESPONSES[validationError]);
        return;
      }

      const normalizedEmail = normalizeEmail(email);

      if (await isEmailTaken(normalizedEmail)) {
        res.status(409).json(EMAIL_TAKEN_RESPONSE);
        return;
      }

      const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

      if ((await createUser(normalizedEmail, passwordHash)) === 'email-taken') {
        res.status(409).json(EMAIL_TAKEN_RESPONSE);
        return;
      }

      res.status(201).json({ code: 'registered', message: 'The registration is succeeded' });
    } catch (error) {
      console.error('Registration failed', error);
      res.status(500).json({ code: 'server-error', message: 'Something went wrong' });
    }
  });

  return router;
}
