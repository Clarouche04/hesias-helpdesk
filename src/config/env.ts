// Charge le contenu du fichier .env dans process.env
import 'dotenv/config'
import { z } from 'zod'

// Description des variables attendues et de leur format
const envSchema = z.object({
  // Les variables d'environnement sont des chaînes : coerce les convertit en nombre
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  DATABASE_URL: z.string().min(1),
  // Un secret trop court est facile à deviner : on impose 32 caractères minimum
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('1d'),
})

// safeParse ne lève pas d'exception : il renvoie un résultat à tester
const result = envSchema.safeParse(process.env)

if (!result.success) {
  // On affiche uniquement les noms des variables en erreur, jamais leurs valeurs (secrets)
  console.error(
    'Configuration .env invalide :',
    Object.keys(result.error.flatten().fieldErrors),
  )
  process.exit(1)
}

// Objet typé, utilisé partout à la place de process.env
export const env = result.data
