import { z } from 'zod'
import { Status } from '../generated/prisma/client.ts'

export const createCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Commentaire vide')
    .max(2000, '2000 caractères maximum'),
})

// Corps de la requête de changement de statut
export const changeStatusSchema = z.object({
  status: z.enum(Status),
})
