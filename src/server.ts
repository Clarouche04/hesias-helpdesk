import http from 'node:http'
import { app } from './app.ts'
import { env } from './config/env.ts'

// Serveur HTTP qui reçoit les requêtes et les passe à Express
const server = http.createServer(app)

server.listen(env.PORT, () => {
  console.log(`Serveur démarré sur http://localhost:${env.PORT}`)
})
