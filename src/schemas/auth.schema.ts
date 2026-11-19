import { z } from 'zod'

// L'email est nettoyé (espaces, majuscules) avant d'être validé : "Alice@X.fr " = "alice@x.fr"
const email = z.string().trim().toLowerCase().pipe(z.email('Email invalide'))

// bcrypt ne lit que les 72 premiers octets : on plafonne donc la longueur
const password = z
  .string()
  .min(8, '8 caractères minimum')
  .max(72, '72 caractères maximum')

export const registerSchema = z.object({ email, password })

// À la connexion, on ne vérifie pas la longueur : on compare simplement avec le hash
export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Mot de passe requis'),
})

// Les types TypeScript sont déduits des schémas : une seule source de vérité
export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
