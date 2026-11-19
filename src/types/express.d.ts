import type { Role } from '../generated/prisma/client.ts'

declare global {
  namespace Express {
    interface Request {
      // Rempli par le middleware loadUser si le JWT est valide
      user?: { id: number; email: string; role: Role; createdAt: Date }
    }
  }
}

// Fait de ce fichier un module (nécessaire pour "declare global")
export {}
