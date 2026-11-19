import express from 'express'
import helmet from 'helmet'
import morgan from 'morgan'
import cookieParser from 'cookie-parser'
import path from 'node:path'
import { env } from './config/env.ts'

export const app = express()

// Moteur de templates EJS, et dossier où se trouvent les vues
app.set('view engine', 'ejs')
app.set('views', path.join(import.meta.dirname, 'views'))

// En-têtes de sécurité HTTP
app.use(helmet())

// Logs des requêtes : "dev" est lisible, et ne contient ni cookies ni corps de requête
app.use(morgan(env.NODE_ENV === 'production' ? 'tiny' : 'dev'))

// Lit le JSON (API) et les formulaires HTML (pages EJS)
app.use(express.json())
app.use(express.urlencoded({ extended: false }))

// Rend le cookie du JWT lisible dans req.cookies
app.use(cookieParser())

// Page d'accueil provisoire pour tester
app.get('/', (_req, res) => {
  res.render('index', { title: 'Hesias Helpdesk' })
})
