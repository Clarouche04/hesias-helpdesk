import { z } from 'zod'
import { Priority, Status } from '../generated/prisma/client.ts'

// Création d'un ticket : titre et description nettoyés puis bornés
export const createTicketSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Titre : 3 caractères minimum')
    .max(120, 'Titre : 120 caractères maximum'),
  description: z
    .string()
    .trim()
    .min(1, 'Description requise')
    .max(5000, 'Description : 5000 caractères maximum'),
  // Si le champ est absent, la priorité vaut NORMALE
  priority: z.enum(Priority).default('NORMALE'),
})

// Filtre ?status= : une chaîne vide (option "Tous" du formulaire) veut dire "pas de filtre"
export const listQuerySchema = z.object({
  status: z
    .union([z.enum(Status), z.literal('')])
    .optional()
    .transform((value) => value || undefined),
})

// Identifiant dans l'URL (/tickets/:id) : entier strictement positif
export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
})

export type CreateTicketInput = z.infer<typeof createTicketSchema>
// Corps de PATCH /api/tickets/:id : soit un changement de statut, soit une prise en charge.
// strictObject refuse les champs en trop : on ne peut pas mélanger les deux actions.
export const patchTicketSchema = z.union([
  z.strictObject({ status: z.enum(Status) }),
  z.strictObject({ assignee: z.literal('me') }),
])
