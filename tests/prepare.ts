//Crée une base de test vide avant les tests, pour ne jamais toucher à dev.db.
import { execSync } from 'node:child_process'
import { rmSync } from 'node:fs'

// On repart d'une base de test vide à chaque lancement
for (const file of ['test.db', 'test.db-journal', 'prisma/test.db']) {
  rmSync(file, { force: true })
}

// On applique les migrations sur la base de test (même forme d'URL que dev.db)
execSync('npx prisma migrate deploy', {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: 'file:./test.db' },
})
