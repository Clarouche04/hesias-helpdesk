import type { Prisma, Status } from '../generated/prisma/client.ts'
import { prisma } from '../lib/prisma.ts'
import { ConflictError, NotFoundError } from '../lib/errors.ts'
import { isStaff } from '../lib/permissions.ts'
import type { AuthUser } from '../lib/permissions.ts'
import type { CreateTicketInput } from '../schemas/ticket.schema.ts'
import { assertTake, assertTransition } from '../lib/ticket-lifecycle.ts'
import { emitTicketCreated, emitTicketUpdated } from '../lib/realtime.ts'

// Champs affichés dans les listes. Explicite : on ne renvoie jamais un objet utilisateur entier
// (on prend seulement l'email de l'auteur et de l'assigné, jamais le hash).
const ticketListSelect = {
  id: true,
  title: true,
  priority: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  authorId: true, // sert au temps réel : savoir à qui envoyer la mise à jour
  author: { select: { email: true } },
  assignee: { select: { email: true } },
  // Nombre de commentaires, calculé par la base (pas de requête en plus)
  _count: { select: { comments: true } },
} satisfies Prisma.TicketSelect

// Page d'un ticket : les champs de la liste, plus la description et le fil des commentaires
const ticketDetailSelect = {
  ...ticketListSelect,
  description: true,
  assigneeId: true, // nécessaire à canTake / assertTake
  comments: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      content: true,
      createdAt: true,
      author: { select: { email: true, role: true } },
    },
  },
} satisfies Prisma.TicketSelect

// Ordre de priorité : plus petit = plus urgent. On ne peut pas laisser la base trier,
// car Prisma trie les enums comme du texte (BASSE, HAUTE, NORMALE), ce qui n'est pas l'ordre voulu.
const PRIORITY_RANK = { HAUTE: 0, NORMALE: 1, BASSE: 2 } as const

// Liste des tickets visibles par l'utilisateur, avec filtre facultatif sur le statut
export async function listTickets(user: AuthUser, status?: Status) {
  const staff = isStaff(user)
  const where: Prisma.TicketWhereInput = {
    // Règle métier : un utilisateur simple ne voit que ses propres tickets
    ...(staff ? {} : { authorId: user.id }),
    ...(status ? { status } : {}),
  }

  const tickets = await prisma.ticket.findMany({
    where,
    select: ticketListSelect,
    // Utilisateur : les plus récents d'abord. Technicien : les plus anciens d'abord (ils attendent depuis plus longtemps)
    orderBy: { createdAt: staff ? 'asc' : 'desc' },
  })

  if (!staff) return tickets

  // Tri technicien : non assignés d'abord, puis priorité, puis date (déjà triée par la base).
  // Array.sort est stable : à égalité, l'ordre par date est conservé.
  return tickets.sort(
    (a, b) =>
      (a.assignee ? 1 : 0) - (b.assignee ? 1 : 0) ||
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority],
  )
}

// Un ticket et ses commentaires
export async function getTicket(user: AuthUser, id: number) {
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    select: ticketDetailSelect,
  })

  // Ticket inexistant ou appartenant à quelqu'un d'autre : même réponse, 404.
  // Avec un 403, on confirmerait à l'utilisateur que ce ticket existe.
  if (!ticket || (!isStaff(user) && ticket.authorId !== user.id)) {
    throw new NotFoundError('Ticket introuvable')
  }
  return ticket
}

// Ouvre un ticket. L'auteur vient de la session, jamais du formulaire.
export async function createTicket(user: AuthUser, input: CreateTicketInput) {
  const ticket = await prisma.ticket.create({
    data: { ...input, authorId: user.id },
    select: ticketListSelect,
  })
  // Prévient les techniciens connectés
  emitTicketCreated(ticket)
  return ticket
}

// Charge le minimum d'un ticket pour contrôler les droits, avec la règle de visibilité.
// Utilisé avant chaque action (commenter, changer de statut) : même 404 que getTicket.
export async function findAccessibleTicket(user: AuthUser, id: number) {
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    select: { id: true, authorId: true, assigneeId: true, status: true },
  })
  if (!ticket || (!isStaff(user) && ticket.authorId !== user.id)) {
    throw new NotFoundError('Ticket introuvable')
  }
  return ticket
}

// Change le statut d'un ticket en appliquant le cycle de vie
export async function changeStatus(user: AuthUser, id: number, to: Status) {
  const ticket = await findAccessibleTicket(user, id)
  assertTransition(user, ticket, to)

  // updateMany avec "status: ticket.status" : l'écriture n'a lieu que si le statut n'a pas changé
  // entre la lecture et l'écriture (deux techniciens qui cliquent en même temps)
  const result = await prisma.ticket.updateMany({
    where: { id, status: ticket.status },
    data: { status: to },
  })
  if (result.count === 0) {
    throw new ConflictError("Le ticket vient d'être modifié, rechargez la page")
  }

  const updated = await prisma.ticket.findUniqueOrThrow({
    where: { id },
    select: ticketListSelect,
  })
  // Prévient en direct les techniciens, l'auteur et ceux qui regardent ce ticket
  emitTicketUpdated(updated)
  return updated
}

// Prend un ticket en charge : il est assigné à l'utilisateur et passe EN_COURS
export async function takeTicket(user: AuthUser, id: number) {
  const ticket = await findAccessibleTicket(user, id)
  assertTake(user, ticket)

  // Un ticket OUVERT passe EN_COURS : on vérifie aussi la transition du cycle de vie.
  // Un ticket déjà EN_COURS (repris par l'admin) reste EN_COURS : il change seulement de technicien.
  if (ticket.status === 'OUVERT') {
    assertTransition(user, ticket, 'EN_COURS', { viaTake: true })
  }

  // L'écriture n'a lieu que si le ticket n'a pas changé depuis la lecture :
  // si deux techniciens cliquent en même temps, un seul réussit
  const result = await prisma.ticket.updateMany({
    where: { id, status: ticket.status, assigneeId: ticket.assigneeId },
    data: { assigneeId: user.id, status: 'EN_COURS' },
  })
  if (result.count === 0) {
    throw new ConflictError("Le ticket vient d'être modifié, rechargez la page")
  }

  const updated = await prisma.ticket.findUniqueOrThrow({
    where: { id },
    select: ticketListSelect,
  })
  emitTicketUpdated(updated)
  return updated
}
