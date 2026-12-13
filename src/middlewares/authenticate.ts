import type { NextFunction, Request, Response } from 'express'
import type { Role } from '../generated/prisma/client.ts'
import { prisma } from '../lib/prisma.ts'
import { verifyToken } from '../lib/jwt.ts'
import { ForbiddenError, UnauthorizedError } from '../lib/errors.ts'
import { publicUserSelect } from '../services/auth.service.ts'

// Nom du cookie qui contient le JWT
export const AUTH_COOKIE = 'token'

// Cherche le JWT : d'abord dans le cookie, sinon dans l'en-tête "Authorization: Bearer ..."
function extractToken(req: Request): string | undefined {
  const cookieToken = req.cookies?.[AUTH_COOKIE]
  if (typeof cookieToken === 'string') return cookieToken

  const header = req.headers.authorization
  if (header?.startsWith('Bearer ')) return header.slice(7)

  return undefined
}

// Middleware global : identifie l'utilisateur s'il y en a un, mais ne bloque jamais.
// Le blocage est fait ensuite par requirePageAuth, requireApiAuth ou requireRole.
export async function loadUser(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  res.locals.user = null // les vues EJS peuvent toujours lire "user"

  const token = extractToken(req)
  if (token) {
    const userId = verifyToken(token)
    if (userId !== null) {
      // L'utilisateur est relu en base à chaque requête : compte supprimé ou rôle modifié = effet immédiat
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: publicUserSelect,
      })
      if (user) {
        req.user = user
        res.locals.user = user
      }
    }
  }
  next()
}

// Pour les pages : pas connecté, redirection vers la connexion
export function requirePageAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!req.user) return res.redirect('/login')
  next()
}

// Pour l'API : pas connecté, erreur 401 (renvoyée en JSON par le middleware d'erreur)
export function requireApiAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!req.user) {
    // Obligatoire dans une réponse 401 (RFC 9110) : indique comment s'authentifier
    res.setHeader('WWW-Authenticate', 'Bearer')
    throw new UnauthorizedError()
  }
  next()
}

// Restreint une route à certains rôles : requireRole("TECH", "ADMIN")
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError()
    if (!roles.includes(req.user.role)) throw new ForbiddenError()
    next()
  }
}

// Renvoie l'utilisateur connecté, ou lève une 401 (ne devrait jamais arriver derrière un garde)
export function getUser(req: Request) {
  if (!req.user) throw new UnauthorizedError()
  return req.user
}
