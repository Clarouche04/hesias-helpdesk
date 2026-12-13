import type { Server as HttpServer } from 'node:http'
import { Server } from 'socket.io'
import { verifyToken } from '../lib/jwt.ts'
import { prisma } from '../lib/prisma.ts'
import { isStaff } from '../lib/permissions.ts'
import type { AuthUser } from '../lib/permissions.ts'
import { setIo } from '../lib/realtime.ts'
import { AUTH_COOKIE } from '../middlewares/authenticate.ts'
import { idParamSchema } from '../schemas/ticket.schema.ts'
import { publicUserSelect } from '../services/auth.service.ts'
import { findAccessibleTicket } from '../services/ticket.service.ts'

// Lit un cookie dans l'en-tête "Cookie: a=1; token=xyz"
function readCookie(
  header: string | undefined,
  name: string,
): string | undefined {
  if (!header) return undefined
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decodeURIComponent(rest.join('='))
  }
  return undefined
}

export function initSockets(httpServer: HttpServer) {
  const io = new Server(httpServer)
  setIo(io)

  // Exécuté à chaque tentative de connexion : on vérifie le JWT du cookie httpOnly
  io.use(async (socket, next) => {
    try {
      const token = readCookie(socket.handshake.headers.cookie, AUTH_COOKIE)
      const userId = token ? verifyToken(token) : null
      if (userId === null) return next(new Error('Authentification requise'))

      // Comme pour les requêtes HTTP : le compte est relu en base
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: publicUserSelect,
      })
      if (!user) return next(new Error('Authentification requise'))

      socket.data.user = user
      next()
    } catch {
      next(new Error('Authentification requise'))
    }
  })

  io.on('connection', (socket) => {
    const user = socket.data.user as AuthUser

    // Chaque utilisateur est dans sa salle personnelle ; les techniciens et l'admin dans "staff"
    socket.join(`user:${user.id}`)
    if (isStaff(user)) socket.join('staff')

    // Le client demande à suivre un ticket : on vérifie qu'il a le droit de le voir
    socket.on('ticket:join', async (ticketId: unknown, ack?: unknown) => {
      let allowed = false
      const parsed = idParamSchema.safeParse({ id: ticketId })
      if (parsed.success) {
        try {
          // Même règle que sur les pages : lève une erreur si le ticket n'est pas accessible
          await findAccessibleTicket(user, parsed.data.id)
          socket.join(`ticket:${parsed.data.id}`)
          allowed = true
        } catch {
          allowed = false
        }
      }
      if (typeof ack === 'function') ack(allowed)
    })
  })
}
