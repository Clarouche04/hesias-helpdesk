import { rateLimit } from 'express-rate-limit'
import { env } from '../config/env.ts'
import { TooManyRequestsError } from '../lib/errors.ts'

// Connexion : 10 échecs maximum par IP sur 15 minutes
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7', // ajoute les en-têtes RateLimit-* à la réponse
  legacyHeaders: false,
  skipSuccessfulRequests: true, // une connexion réussie ne compte pas
  skip: () => env.NODE_ENV === 'test', // ne gêne pas les futurs tests automatiques
  // On passe par le middleware d'erreur pour avoir la même réponse que les autres erreurs
  handler: (_req, _res, next) => next(new TooManyRequestsError()),
})

// Inscription : 10 créations de compte par IP sur 15 minutes
export const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  handler: (_req, _res, next) => next(new TooManyRequestsError()),
})
