import { Router } from 'express'
import type { Request, Response } from 'express'
import { env } from '../config/env.ts'
import { HttpError } from '../lib/errors.ts'
import { signToken } from '../lib/jwt.ts'
import { loginSchema, registerSchema } from '../schemas/auth.schema.ts'
import { login, register } from '../services/auth.service.ts'
import { loginLimiter, registerLimiter } from '../middlewares/rate-limit.ts'
import { AUTH_COOKIE } from '../middlewares/authenticate.ts'

export const authRouter = Router()

// Pose le JWT dans un cookie que le JavaScript du navigateur ne peut pas lire
function setAuthCookie(res: Response, token: string) {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true, // illisible par JavaScript (protège le token d'un vol par XSS)
    sameSite: 'lax', // non envoyé lors d'un POST venant d'un autre site (protège du CSRF)
    secure: env.NODE_ENV === 'production', // en production, uniquement via HTTPS
  })
}

// Récupère l'email tapé pour le réafficher dans le formulaire après une erreur
function typedEmail(req: Request): string {
  return typeof req.body?.email === 'string' ? req.body.email : ''
}

// --- Inscription ---

authRouter.get('/register', (req, res) => {
  if (req.user) return res.redirect('/') // déjà connecté
  res.render('register', { title: 'Inscription', error: null, email: '' })
})

authRouter.post('/register', registerLimiter, async (req, res) => {
  // Validation Zod de ce qui arrive du formulaire
  const parsed = registerSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).render('register', {
      title: 'Inscription',
      error: parsed.error.issues[0]?.message ?? 'Données invalides',
      email: typedEmail(req),
    })
  }

  try {
    const user = await register(parsed.data)
    // Connexion automatique après l'inscription
    setAuthCookie(res, signToken(user.id))
    res.redirect('/')
  } catch (error) {
    // Erreur métier (par exemple email déjà pris) : on réaffiche le formulaire
    if (error instanceof HttpError) {
      return res.status(error.status).render('register', {
        title: 'Inscription',
        error: error.message,
        email: typedEmail(req),
      })
    }
    throw error // erreur inattendue : middleware d'erreur global
  }
})

// --- Connexion ---

authRouter.get('/login', (req, res) => {
  if (req.user) return res.redirect('/')
  res.render('login', { title: 'Connexion', error: null, email: '' })
})

authRouter.post('/login', loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).render('login', {
      title: 'Connexion',
      error: parsed.error.issues[0]?.message ?? 'Données invalides',
      email: typedEmail(req),
    })
  }

  try {
    const user = await login(parsed.data)
    setAuthCookie(res, signToken(user.id))
    res.redirect('/')
  } catch (error) {
    if (error instanceof HttpError) {
      return res.status(error.status).render('login', {
        title: 'Connexion',
        error: error.message,
        email: typedEmail(req),
      })
    }
    throw error
  }
})

// --- Déconnexion ---
// En POST et non en GET : une simple image ou un lien d'un autre site ne doit pas pouvoir déconnecter

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE)
  res.redirect('/login')
})
