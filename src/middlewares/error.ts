import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ZodError } from 'zod'
import { env } from '../config/env.ts'
import { HttpError, NotFoundError } from '../lib/errors.ts'

// Route inconnue : on fabrique une 404 qui passe par le middleware d'erreur
export const notFound: RequestHandler = (_req, _res, next) => {
  next(new NotFoundError('Page introuvable'))
}

// Doit avoir 4 paramètres pour qu'Express le reconnaisse comme middleware d'erreur
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  // Si la réponse est déjà partie, on laisse Express gérer
  if (res.headersSent) return next(err)

  let status = 500
  let message = 'Erreur interne du serveur'
  let issues: { path: string; message: string }[] | undefined

  if (err instanceof HttpError) {
    // Erreur voulue : son message est écrit pour être montré à l'utilisateur
    status = err.status
    message = err.message
  } else if (err instanceof ZodError) {
    status = 400
    message = 'Données invalides'
    issues = err.issues.map((i) => ({
      path: i.path.join('.'),
      message: i.message,
    }))
  } else if (
    typeof err?.status === 'number' &&
    err.status >= 400 &&
    err.status < 500
  ) {
    // Erreur d'Express lui-même (par exemple un JSON mal formé)
    status = err.status
    message = 'Requête invalide'
  } else {
    // Erreur inattendue : on la garde pour les logs, jamais dans la réponse
    console.error(
      'Erreur non gérée :',
      env.NODE_ENV === 'development' ? err : err?.message,
    )
  }

  // L'API répond en JSON, les pages en HTML
  const wantsJson =
    req.originalUrl.startsWith('/api') ||
    req.accepts(['html', 'json']) === 'json'
  if (wantsJson) {
    res
      .status(status)
      .json({ error: { status, message, ...(issues && { issues }) } })
  } else {
    res
      .status(status)
      .render('error', { title: `Erreur ${status}`, status, message })
  }
}
