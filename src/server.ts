import http from 'node:http'
import { app } from './app.ts'
import { env } from './config/env.ts'
import { initSockets } from './sockets/index.ts'

const server = http.createServer(app)

// Socket.IO s'attache au même serveur HTTP que Express
initSockets(server)

server.listen(env.PORT, () => {
  console.log(`Serveur démarré sur http://localhost:${env.PORT}`)
})
