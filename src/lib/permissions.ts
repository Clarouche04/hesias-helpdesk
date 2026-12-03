import type { Role } from '../generated/prisma/client.ts'

// Ce dont les services ont besoin de savoir sur la personne connectée
export type AuthUser = { id: number; role: Role }

// Technicien ou admin : peut voir tous les tickets
export function isStaff(user: AuthUser): boolean {
  return user.role === 'TECH' || user.role === 'ADMIN'
}
