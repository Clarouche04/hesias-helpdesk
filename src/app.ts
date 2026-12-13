import express from 'express'
import helmet from 'helmet'
import morgan from 'morgan'
import cookieParser from 'cookie-parser'
import path from 'node:path'
import { env } from './config/env.ts'
import { loadUser } from './middlewares/authenticate.ts'
import { errorHandler, notFound } from './middlewares/error.ts'
import { authRouter } from './routes/auth.routes.ts'
import { ticketRouter } from './routes/ticket.routes.ts'
import { apiRouter } from './routes/api.routes.ts'
import { adminRouter } from './routes/admin.routes.ts'

export const app = express()

app.set('view engine', 'ejs')
app.set('views', path.join(import.meta.dirname, 'views'))

app.use(express.static(path.join(import.meta.dirname, '../public')))
app.use(helmet())
app.use(morgan(env.NODE_ENV === 'production' ? 'tiny' : 'dev'))
app.use(express.json())
app.use(express.urlencoded({ extended: false }))
app.use(cookieParser())

// Après cookieParser : identifie l'utilisateur à chaque requête
app.use(loadUser)

// Un utilisateur connecté arrive directement sur ses tickets
app.get('/', (req, res) => {
  if (req.user) return res.redirect('/tickets')
  res.render('index', { title: 'Accueil' })
})

app.use(authRouter)
app.use(ticketRouter)
app.use(adminRouter)
app.use('/api', apiRouter)

// Toujours en dernier : d'abord la 404, puis le gestionnaire d'erreurs
app.use(notFound)
app.use(errorHandler)
