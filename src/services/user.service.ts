import { Prisma } from '../generated/prisma/client.ts'
import type { Role } from '../generated/prisma/client.ts'
import { prisma } from '../lib/prisma.ts'
import { ConflictError, NotFoundError } from '../lib/errors.ts'
import type { AuthUser } from '../lib/permissions.ts'
import { disconnectUser } from '../lib/realtime.ts'
import { publicUserSelect } from './auth.service.ts'

// Liste des comptes : champs publics seulement (jamais passwordHash) + nombre de tickets
export async function listUsers() {
  return prisma.user.findMany({
    select: { ...publicUserSelect, _count: { select: { tickets: true } } },
    orderBy: { createdAt: 'asc' },
  })
}

// P2025 = "enregistrement introuvable" : le compte a été supprimé entre-temps
function isRecordNotFound(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2025'
  )
}

export async function updateUserRole(
  actor: AuthUser,
  targetId: number,
  role: Role,
) {
  // Garde-fou : un admin ne peut pas se rétrograder lui-même (il resterait sans admin)
  if (actor.id === targetId) {
    throw new ConflictError('Vous ne pouvez pas modifier votre propre rôle')
  }

  try {
    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { role },
      select: publicUserSelect,
    })
    // Ses connexions temps réel gardent l'ancien rôle : on les coupe,
    // elles se rétabliront avec le nouveau rôle au prochain rechargement de page
    disconnectUser(targetId)
    return updated
  } catch (error) {
    if (isRecordNotFound(error)) throw new NotFoundError('Compte introuvable')
    throw error // toute autre erreur remonte au middleware d'erreur
  }
}

export async function deleteUser(actor: AuthUser, targetId: number) {
  // Garde-fou : un admin ne supprime pas son propre compte
  if (actor.id === targetId) {
    throw new ConflictError('Vous ne pouvez pas supprimer votre propre compte')
  }

  try {
    // Les tickets et commentaires de ce compte sont supprimés par la base (onDelete: Cascade).
    // Les tickets qui lui étaient assignés restent, sans assigné (onDelete: SetNull).
    await prisma.user.delete({ where: { id: targetId } })
    // Le compte n'existe plus : on coupe ses connexions temps réel
    disconnectUser(targetId)
  } catch (error) {
    if (isRecordNotFound(error)) throw new NotFoundError('Compte introuvable')
    throw error
  }
}
