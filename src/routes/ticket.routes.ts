import { Router } from 'express'
import type { Request } from 'express'
import { NotFoundError } from '../lib/errors.ts'
import { getUser, requirePageAuth } from '../middlewares/authenticate.ts'
import {
  createTicketSchema,
  idParamSchema,
  listQuerySchema,
} from '../schemas/ticket.schema.ts'
import {
  changeStatus,
  createTicket,
  getTicket,
  listTickets,
  takeTicket,
} from '../services/ticket.service.ts'
import {
  changeStatusSchema,
  createCommentSchema,
} from '../schemas/comment.schema.ts'
import { availableStatusChanges, canTake } from '../lib/ticket-lifecycle.ts'
import { addComment } from '../services/comment.service.ts'

export const ticketRouter = Router()

// Toutes les pages /tickets exigent d'être connecté (sinon redirection vers /login)
ticketRouter.use('/tickets', requirePageAuth)

// Lit et valide l'identifiant de l'URL. Un id invalide ("abc", "-3") revient à un ticket introuvable.
function parseId(req: Request): number {
  const parsed = idParamSchema.safeParse(req.params)
  if (!parsed.success) throw new NotFoundError('Ticket introuvable')
  return parsed.data.id
}

// --- Liste (filtrable par statut) ---
ticketRouter.get('/tickets', async (req, res) => {
  const user = getUser(req)
  // Un filtre invalide (?status=nimporte) est simplement ignoré sur les pages
  const query = listQuerySchema.safeParse(req.query)
  const status = query.success ? query.data.status : undefined

  const tickets = await listTickets(user, status)
  res.render('tickets/index', {
    title: 'Tickets',
    tickets,
    status: status ?? '',
  })
})

// --- Formulaire d'ouverture ---
// Déclaré avant "/tickets/:id", sinon "new" serait pris pour un identifiant
ticketRouter.get('/tickets/new', (_req, res) => {
  res.render('tickets/new', {
    title: 'Nouveau ticket',
    error: null,
    values: {},
  })
})

ticketRouter.post('/tickets', async (req, res) => {
  const user = getUser(req)

  const parsed = createTicketSchema.safeParse(req.body)
  if (!parsed.success) {
    // On réaffiche le formulaire avec le premier message d'erreur et ce qui a été saisi
    return res.status(400).render('tickets/new', {
      title: 'Nouveau ticket',
      error: parsed.error.issues[0]?.message ?? 'Données invalides',
      values: req.body ?? {},
    })
  }

  const ticket = await createTicket(user, parsed.data)
  res.redirect(`/tickets/${ticket.id}`)
})

// --- Détail d'un ticket ---
ticketRouter.get('/tickets/:id', async (req, res) => {
  const user = getUser(req)
  const ticket = await getTicket(user, parseId(req))
  res.render('tickets/show', {
    title: `Ticket #${ticket.id}`,
    ticket,
    canComment: ticket.status !== 'FERME',
    statusActions: availableStatusChanges(user, ticket),
    canTake: canTake(user, ticket), // bouton "Prendre en charge"
  })
})

// --- Ajouter un commentaire ---
ticketRouter.post('/tickets/:id/comments', async (req, res) => {
  const id = parseId(req)
  // parse (et non safeParse) : en cas d'erreur, ZodError arrive au middleware d'erreur (400)
  const { content } = createCommentSchema.parse(req.body)
  await addComment(getUser(req), id, content)
  res.redirect(`/tickets/${id}`)
})

// --- Changer le statut (technicien : résoudre, fermer / auteur : rouvrir) ---
ticketRouter.post('/tickets/:id/status', async (req, res) => {
  const id = parseId(req)
  const { status } = changeStatusSchema.parse(req.body)
  await changeStatus(getUser(req), id, status)
  res.redirect(`/tickets/${id}`)
})
// --- Prendre un ticket en charge ---
ticketRouter.post('/tickets/:id/take', async (req, res) => {
  const id = parseId(req)
  await takeTicket(getUser(req), id)
  res.redirect(`/tickets/${id}`)
})
