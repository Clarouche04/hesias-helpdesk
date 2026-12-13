//Il fixe les variables d'environnement avant d'importer l'application, parce que config/env.ts les lit au chargement.

// Variables de test : définies avant l'import de l'application
process.env.NODE_ENV = 'test' // désactive aussi le rate-limit
process.env.DATABASE_URL = 'file:./test.db'
process.env.JWT_SECRET = 'secret-utilise-uniquement-pour-les-tests-0123456789'

// Import dynamique : il doit avoir lieu après les lignes ci-dessus
export const app = (await import('../src/app.ts')).app
export const prisma = (await import('../src/lib/prisma.ts')).prisma
