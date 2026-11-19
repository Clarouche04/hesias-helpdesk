import bcrypt from 'bcrypt'
import { Prisma } from '../generated/prisma/client.ts'
import { prisma } from '../lib/prisma.ts'
import { ConflictError, UnauthorizedError } from '../lib/errors.ts'
import type { LoginInput, RegisterInput } from '../schemas/auth.schema.ts'

// Les seuls champs d'un utilisateur qu'on a le droit de renvoyer : jamais passwordHash
export const publicUserSelect = {
  id: true,
  email: true,
  role: true,
  createdAt: true,
} satisfies Prisma.UserSelect

// Hash factice : sert à faire le même travail quand l'email n'existe pas (voir login)
const DUMMY_HASH = bcrypt.hashSync('mot-de-passe-factice', 10)

export async function register({ email, password }: RegisterInput) {
  const passwordHash = await bcrypt.hash(password, 10)

  try {
    // Pas de "role" ici : la base applique la valeur par défaut USER
    return await prisma.user.create({
      data: { email, passwordHash },
      select: publicUserSelect,
    })
  } catch (error) {
    // P2002 = contrainte d'unicité violée : l'email existe déjà
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictError('Cet email est déjà utilisé')
    }
    throw error // toute autre erreur remonte au middleware d'erreur
  }
}

export async function login({ email, password }: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email } })

  // On compare toujours un hash, même si l'email n'existe pas :
  // sinon la différence de temps de réponse révèle quels emails ont un compte
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH)

  // Même message dans les deux cas : on ne dit pas si c'est l'email ou le mot de passe
  if (!user || !valid) {
    throw new UnauthorizedError('Email ou mot de passe incorrect')
  }

  // On renvoie l'utilisateur sans son hash
  const { passwordHash: _hash, ...safeUser } = user
  return safeUser
}
