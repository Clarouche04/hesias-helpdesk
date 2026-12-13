import type { Server } from 'socket.io'

// Le serveur Socket.IO, renseigné au démarrage (vide pendant des tests sans serveur)
let io: Server | null = null

export function setIo(server: Server) {
  io = server
}

// Tout ticket envoyé doit au moins avoir un id et un auteur
type TicketPayload = { id: number; authorId: number }

// Nouveau ticket : seuls les techniciens (salle "staff") le reçoivent
export function emitTicketCreated(ticket: TicketPayload) {
  io?.to('staff').emit('ticket:created', ticket)
}

// Ticket modifié (statut, assignation) : les techniciens, l'auteur et ceux qui regardent ce ticket
export function emitTicketUpdated(ticket: TicketPayload) {
  io?.to('staff')
    .to(`user:${ticket.authorId}`)
    .to(`ticket:${ticket.id}`)
    .emit('ticket:updated', ticket)
}

// Nouveau commentaire : mêmes destinataires. Un socket présent dans plusieurs salles ne reçoit qu'un seul message.
export function emitCommentCreated(
  authorId: number,
  ticketId: number,
  comment: object,
) {
  io?.to('staff')
    .to(`user:${authorId}`)
    .to(`ticket:${ticketId}`)
    .emit('comment:created', { ticketId, comment })
}

// Coupe les connexions d'un utilisateur (rôle modifié ou compte supprimé)
export function disconnectUser(userId: number) {
  io?.in(`user:${userId}`).disconnectSockets(true)
}
