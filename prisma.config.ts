// Charge le .env : Prisma 7 ne le fait plus automatiquement
import 'dotenv/config'
import { defineConfig, env } from 'prisma/config'

export default defineConfig({
  // Emplacement du schéma
  schema: 'prisma/schema.prisma',
  migrations: {
    // Dossier des migrations, et commande du seed (lancée par "prisma db seed")
    path: 'prisma/migrations',
    seed: 'node prisma/seed.ts',
  },
  datasource: {
    // L'URL vient du .env (jamais écrite en dur)
    url: env('DATABASE_URL'),
  },
})
