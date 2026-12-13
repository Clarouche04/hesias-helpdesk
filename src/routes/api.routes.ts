import { Router } from 'express'
import { signToken } from '../lib/jwt.ts'
import { getUser, requireApiAuth } from '../middlewares/authenticate.ts'
import { loginLimiter } from '../middlewares/rate-limit.ts'
import { loginSchema } from '../schemas/auth.schema.ts'
import {
  changeStatusSchema,
  createCommentSchema,
} from '../schemas/comment.schema.ts'
import {
  createTicketSchema,
  idParamSchema,
  listQuerySchema,
  patchTicketSchema,
} from '../schemas/ticket.schema.ts'
import { login } from '../services/auth.service.ts'
import { addComment } from '../services/comment.service.ts'
import {
  changeStatus,
  createTicket,
  getTicket,
  listTickets,
  takeTicket,
} from '../services/ticket.service.ts'

export const apiRouter = Router()

// --- Obtenir un JWT (route publique) ---
// Le JWT est aussi accepté depuis le cookie : cette route sert aux clients sans navigateur
apiRouter.post('/auth/login', loginLimiter, async (req, res) => {
  // parse : si les données sont invalides, ZodError part au middleware d'erreur (400 en JSON)
  const user = await login(loginSchema.parse(req.body))
  res.json({ token: signToken(user.id), user })
})

// Tout ce qui suit exige un JWT valide (cookie ou en-tête "Authorization: Bearer ...")
apiRouter.use(requireApiAuth)

// GET /api/tickets : mes tickets (ou tous pour un technicien), filtre ?status=
apiRouter.get('/tickets', async (req, res) => {
  // Contrairement aux pages, un filtre invalide est ici une erreur 400 : l'API ne devine pas
  const { status } = listQuerySchema.parse(req.query)
  res.json(await listTickets(getUser(req), status))
})

// GET /api/tickets/:id : un ticket et ses commentaires
apiRouter.get('/tickets/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params)
  res.json(await getTicket(getUser(req), id))
})

// POST /api/tickets : ouvrir un ticket (201 Created + en-tête Location)
apiRouter.post('/tickets', async (req, res) => {
  const ticket = await createTicket(
    getUser(req),
    createTicketSchema.parse(req.body),
  )
  res.status(201).location(`/api/tickets/${ticket.id}`).json(ticket)
})

// PATCH /api/tickets/:id : changer le statut { "status": "RESOLU" } ou s'assigner { "assignee": "me" }
apiRouter.patch('/tickets/:id', async (req, res) => {
  const user = getUser(req)
  const { id } = idParamSchema.parse(req.params)
  const body = patchTicketSchema.parse(req.body)

  // Les mêmes services que les pages : les règles métier sont donc identiques
  const ticket =
    'status' in body
      ? await changeStatus(user, id, body.status)
      : await takeTicket(user, id)
  res.json(ticket)
})

// POST /api/tickets/:id/comments : commenter (201 Created)
apiRouter.post('/tickets/:id/comments', async (req, res) => {
  const { id } = idParamSchema.parse(req.params)
  const { content } = createCommentSchema.parse(req.body)
  const comment = await addComment(getUser(req), id, content)
  res.status(201).json(comment)
})
