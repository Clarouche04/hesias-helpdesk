import { z } from 'zod'
import { Role } from '../generated/prisma/client.ts'

// Corps du formulaire de changement de rôle
export const updateRoleSchema = z.object({
  role: z.enum(Role),
})

// Identifiant du compte dans l'URL : entier strictement positif
export const userIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
})
