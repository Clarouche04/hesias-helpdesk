import jwt from 'jsonwebtoken'
import type { SignOptions } from 'jsonwebtoken'
import { z } from 'zod'
import { env } from '../config/env.ts'

// Le JWT ne contient que l'identifiant : le rôle est relu en base à chaque requête,
// pour qu'un changement de rôle (ou une suppression de compte) soit pris en compte tout de suite
const payloadSchema = z.object({ sub: z.coerce.number().int().positive() })

export function signToken(userId: number): string {
  return jwt.sign({}, env.JWT_SECRET, {
    subject: String(userId), // "sub" : à qui appartient le token
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    algorithm: 'HS256', // algorithme imposé
  })
}

// Renvoie l'id de l'utilisateur, ou null si le token est invalide, falsifié ou expiré
export function verifyToken(token: string): number | null {
  try {
    // On impose l'algorithme à la vérification aussi (évite les attaques sur "alg")
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] })
    const parsed = payloadSchema.safeParse(decoded)
    return parsed.success ? parsed.data.sub : null
  } catch {
    return null
  }
}
