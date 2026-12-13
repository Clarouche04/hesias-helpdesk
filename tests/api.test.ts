import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import bcrypt from 'bcrypt'
import { app, prisma } from './helpers.ts'

const PASSWORD = 'Test1234!'

// Connexion par l'API : renvoie le JWT du compte
async function login(email: string): Promise<string> {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password: PASSWORD })
  return res.body.token
}

// Raccourci : envoie une requête avec le JWT dans l'en-tête Authorization
function as(token: string, method: 'get' | 'post' | 'patch', url: string) {
  return request(app)[method](url).set('Authorization', `Bearer ${token}`)
}

describe('API Hesias Helpdesk', () => {
  let alice: string
  let tech: string
  let tech2: string
  let admin: string
  let bobId: number
  let ticketId: number

  // Création des comptes de test (mots de passe hachés comme dans l'application)
  before(async () => {
    const passwordHash = await bcrypt.hash(PASSWORD, 4) // coût faible : tests plus rapides
    const accounts = [
      ['alice@test.fr', 'USER'],
      ['bob@test.fr', 'USER'],
      ['tech@test.fr', 'TECH'],
      ['tech2@test.fr', 'TECH'],
      ['admin@test.fr', 'ADMIN'],
    ] as const
    for (const [email, role] of accounts) {
      const user = await prisma.user.create({
        data: { email, passwordHash, role },
      })
      if (email === 'bob@test.fr') bobId = user.id
    }
    alice = await login('alice@test.fr')
    tech = await login('tech@test.fr')
    tech2 = await login('tech2@test.fr')
    admin = await login('admin@test.fr')
  })

  after(async () => {
    await prisma.$disconnect()
  })

  it('refuse une requête sans token (401)', async () => {
    const res = await request(app).get('/api/tickets')
    assert.equal(res.status, 401)
    assert.equal(res.headers['www-authenticate'], 'Bearer')
  })

  it('refuse un token invalide (401)', async () => {
    const res = await as('faux', 'get', '/api/tickets')
    assert.equal(res.status, 401)
  })

  it('crée un ticket avec une validation Zod (201 puis 400)', async () => {
    const ok = await as(alice, 'post', '/api/tickets').send({
      title: 'Wi-Fi coupé',
      description: 'Depuis ce matin',
    })
    assert.equal(ok.status, 201)
    assert.ok(ok.headers.location)
    ticketId = ok.body.id

    const bad = await as(alice, 'post', '/api/tickets').send({
      title: 'ab',
      description: 'x',
    })
    assert.equal(bad.status, 400)
  })

  it("ignore les champs en trop : l'auteur et le statut ne se choisissent pas", async () => {
    const res = await as(alice, 'post', '/api/tickets').send({
      title: 'Test champs en trop',
      description: 'x',
      authorId: bobId,
      status: 'FERME',
    })
    assert.equal(res.status, 201)
    assert.equal(res.body.status, 'OUVERT')
    assert.notEqual(res.body.authorId, bobId)
  })

  it("un utilisateur ne voit que ses tickets (404 sur celui d'un autre)", async () => {
    const bobTicket = await prisma.ticket.create({
      data: { title: 'Ticket de Bob', description: 'x', authorId: bobId },
    })
    const list = await as(alice, 'get', '/api/tickets')
    assert.ok(
      list.body.every((t: { authorId: number }) => t.authorId !== bobId),
    )

    const res = await as(alice, 'get', `/api/tickets/${bobTicket.id}`)
    assert.equal(res.status, 404)
  })

  it('un technicien voit tous les tickets', async () => {
    const res = await as(tech, 'get', '/api/tickets')
    assert.equal(res.status, 200)
    assert.ok(res.body.some((t: { authorId: number }) => t.authorId === bobId))
  })

  it('un utilisateur ne prend pas un ticket en charge (403)', async () => {
    const res = await as(alice, 'patch', `/api/tickets/${ticketId}`).send({
      assignee: 'me',
    })
    assert.equal(res.status, 403)
  })

  it("un technicien prend un ticket, un autre ne le reprend pas, mais l'admin si", async () => {
    const taken = await as(tech, 'patch', `/api/tickets/${ticketId}`).send({
      assignee: 'me',
    })
    assert.equal(taken.status, 200)
    assert.equal(taken.body.status, 'EN_COURS')

    const other = await as(tech2, 'patch', `/api/tickets/${ticketId}`).send({
      assignee: 'me',
    })
    assert.equal(other.status, 409)

    const byAdmin = await as(admin, 'patch', `/api/tickets/${ticketId}`).send({
      assignee: 'me',
    })
    assert.equal(byAdmin.status, 200)
  })

  it('refuse de mélanger changement de statut et assignation (400)', async () => {
    const res = await as(tech, 'patch', `/api/tickets/${ticketId}`).send({
      status: 'RESOLU',
      assignee: 'me',
    })
    assert.equal(res.status, 400)
  })

  it("seul l'auteur rouvre un ticket résolu", async () => {
    const solved = await as(tech, 'patch', `/api/tickets/${ticketId}`).send({
      status: 'RESOLU',
    })
    assert.equal(solved.status, 200)

    const byTech = await as(tech, 'patch', `/api/tickets/${ticketId}`).send({
      status: 'OUVERT',
    })
    assert.equal(byTech.status, 403)

    const byAuthor = await as(alice, 'patch', `/api/tickets/${ticketId}`).send({
      status: 'OUVERT',
    })
    assert.equal(byAuthor.status, 200)
    assert.equal(byAuthor.body.status, 'OUVERT')
  })

  it('un ticket fermé ne se commente plus et ne se rouvre pas (409)', async () => {
    const aliceId = (
      await prisma.user.findUniqueOrThrow({ where: { email: 'alice@test.fr' } })
    ).id
    const closed = await prisma.ticket.create({
      data: {
        title: 'Ticket fermé',
        description: 'x',
        authorId: aliceId,
        status: 'FERME',
      },
    })

    const comment = await as(
      tech,
      'post',
      `/api/tickets/${closed.id}/comments`,
    ).send({ content: 'test' })
    assert.equal(comment.status, 409)

    const reopen = await as(alice, 'patch', `/api/tickets/${closed.id}`).send({
      status: 'OUVERT',
    })
    assert.equal(reopen.status, 409)
  })

  it('un commentaire vide est refusé (400), un commentaire valide est créé (201)', async () => {
    const bad = await as(
      alice,
      'post',
      `/api/tickets/${ticketId}/comments`,
    ).send({ content: '' })
    assert.equal(bad.status, 400)

    const ok = await as(
      alice,
      'post',
      `/api/tickets/${ticketId}/comments`,
    ).send({ content: 'Merci' })
    assert.equal(ok.status, 201)
  })

  it('ne renvoie jamais de hash de mot de passe', async () => {
    const res = await as(tech, 'get', `/api/tickets/${ticketId}`)
    assert.equal(res.status, 200)
    assert.doesNotMatch(JSON.stringify(res.body), /passwordHash|\$2b\$/)
  })

  it('un compte supprimé perd son accès immédiatement (401)', async () => {
    await prisma.user.delete({ where: { email: 'alice@test.fr' } })
    const res = await as(alice, 'get', '/api/tickets')
    assert.equal(res.status, 401)
  })

  it('une route inconnue répond en JSON (404)', async () => {
    const res = await as(tech, 'get', '/api/inconnu')
    assert.equal(res.status, 404)
    assert.equal(res.body.error.status, 404)
  })
})
