import { prisma } from '../lib/prisma.ts'
import { ConflictError } from '../lib/errors.ts'
import type { AuthUser } from '../lib/permissions.ts'
import { findAccessibleTicket } from './ticket.service.ts'

export async function addComment(
  user: AuthUser,
  ticketId: number,
  content: string,
) {
  // L'auteur du ticket et les techniciens peuvent commenter : un autre utilisateur reçoit une 404
  const ticket = await findAccessibleTicket(user, ticketId)

  // Règle métier : un ticket fermé ne se commente plus
  if (ticket.status === 'FERME') {
    throw new ConflictError('Ce ticket est fermé : il ne se commente plus')
  }

  return prisma.comment.create({
    // L'auteur du commentaire vient de la session, jamais de la requête
    data: { content, authorId: user.id, ticketId },
    select: {
      id: true,
      content: true,
      createdAt: true,
      author: { select: { email: true, role: true } },
    },
  })
}
