import type { Status } from '../generated/prisma/client.ts'
import { BadRequestError, ConflictError, ForbiddenError } from './errors.ts'
import { isStaff } from './permissions.ts'
import type { AuthUser } from './permissions.ts'

// Table des transitions autorisées : pour chaque statut, les statuts qu'on peut atteindre.
// C'est la seule source de vérité du cycle de vie.
export const TRANSITIONS: Record<Status, Status[]> = {
  OUVERT: ['EN_COURS'],
  EN_COURS: ['RESOLU'],
  RESOLU: ['FERME', 'OUVERT'], // OUVERT = réouverture par l'auteur
  FERME: [], // état final : plus aucun changement
}

type TicketState = { status: Status; authorId: number }

// Vérifie qu'un changement de statut est permis, sinon lève l'erreur HTTP adaptée.
// Ordre : les droits d'abord (403), puis l'état du ticket (409).
export function assertTransition(
  user: AuthUser,
  ticket: TicketState,
  to: Status,
  options: { viaTake?: boolean } = {},
) {
  // 1. Droits
  if (to === 'OUVERT') {
    // Rouvrir un ticket résolu : seul son auteur (même pas un admin)
    if (ticket.authorId !== user.id) {
      throw new ForbiddenError("Seul l'auteur peut rouvrir son ticket")
    }
  } else if (!isStaff(user)) {
    throw new ForbiddenError(
      "Seuls les techniciens et l'admin changent le statut",
    )
  }

  // 2. État du ticket
  if (ticket.status === 'FERME') {
    throw new ConflictError('Un ticket fermé ne change plus de statut')
  }
  if (!TRANSITIONS[ticket.status].includes(to)) {
    throw new ConflictError(`Passage de ${ticket.status} à ${to} impossible`)
  }

  // 3. EN_COURS n'est atteint que par la prise en charge (Phase 5), qui assigne le technicien
  if (to === 'EN_COURS' && !options.viaTake) {
    throw new BadRequestError(
      'Un ticket passe EN_COURS quand un technicien le prend en charge',
    )
  }
}

// Statuts que cet utilisateur peut choisir maintenant : sert à afficher les bons boutons.
// Ce n'est qu'un confort d'affichage : la vraie vérification reste assertTransition, côté serveur.
export function availableStatusChanges(
  user: AuthUser,
  ticket: TicketState,
): Status[] {
  return TRANSITIONS[ticket.status].filter((to) => {
    if (to === 'EN_COURS') return false
    if (to === 'OUVERT') return ticket.authorId === user.id
    return isStaff(user)
  })
}
type TakeState = TicketState & { assigneeId: number | null }

// Vérifie qu'un utilisateur peut prendre ce ticket en charge, sinon lève l'erreur HTTP adaptée.
// Source unique de vérité : la même fonction sert au serveur (assertTake) et à l'affichage (canTake).
export function assertTake(user: AuthUser, ticket: TakeState) {
  // Seuls les techniciens et l'admin prennent un ticket en charge
  if (!isStaff(user)) {
    throw new ForbiddenError(
      "Seuls les techniciens et l'admin prennent un ticket en charge",
    )
  }

  // Un ticket résolu ou fermé ne se prend plus en charge
  if (ticket.status === 'RESOLU' || ticket.status === 'FERME') {
    throw new ConflictError('Ce ticket est déjà résolu ou fermé')
  }

  // Un ticket assigné ne se reprend pas par un autre technicien, sauf par l'admin
  const takenByAnother =
    ticket.assigneeId !== null && ticket.assigneeId !== user.id
  if (takenByAnother && user.role !== 'ADMIN') {
    throw new ConflictError(
      'Ce ticket est déjà pris en charge par un autre technicien',
    )
  }

  // Inutile de reprendre un ticket qu'on a déjà en cours
  if (ticket.status === 'EN_COURS' && ticket.assigneeId === user.id) {
    throw new ConflictError('Vous avez déjà pris en charge ce ticket')
  }
}

// Pour l'affichage du bouton : vrai si assertTake ne lève pas d'erreur
export function canTake(user: AuthUser, ticket: TakeState): boolean {
  try {
    assertTake(user, ticket)
    return true
  } catch {
    return false
  }
}
