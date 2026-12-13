import { Router } from 'express'
import type { Request } from 'express'
import { NotFoundError } from '../lib/errors.ts'
import {
  getUser,
  requirePageAuth,
  requireRole,
} from '../middlewares/authenticate.ts'
import { updateRoleSchema, userIdParamSchema } from '../schemas/admin.schema.ts'
import {
  deleteUser,
  listUsers,
  updateUserRole,
} from '../services/user.service.ts'

export const adminRouter = Router()

// Tout /admin : d'abord connecté (sinon redirection vers /login), puis rôle ADMIN (sinon 403)
adminRouter.use('/admin', requirePageAuth, requireRole('ADMIN'))

// Lit et valide l'identifiant du compte dans l'URL
function parseUserId(req: Request): number {
  const parsed = userIdParamSchema.safeParse(req.params)
  if (!parsed.success) throw new NotFoundError('Compte introuvable')
  return parsed.data.id
}

adminRouter.get('/admin', (_req, res) => {
  res.redirect('/admin/users')
})

// --- Liste des comptes ---
adminRouter.get('/admin/users', async (_req, res) => {
  res.render('admin/users', {
    title: 'Gestion des comptes',
    users: await listUsers(),
    roles: ['USER', 'TECH', 'ADMIN'],
  })
})

// --- Changer le rôle d'un compte ---
adminRouter.post('/admin/users/:id/role', async (req, res) => {
  const id = parseUserId(req)
  // parse : un rôle invalide donne une erreur 400 via le middleware d'erreur
  const { role } = updateRoleSchema.parse(req.body)
  await updateUserRole(getUser(req), id, role)
  res.redirect('/admin/users')
})

// --- Supprimer un compte ---
// En POST : les formulaires HTML ne savent faire que GET et POST
adminRouter.post('/admin/users/:id/delete', async (req, res) => {
  await deleteUser(getUser(req), parseUserId(req))
  res.redirect('/admin/users')
})
