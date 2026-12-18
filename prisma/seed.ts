import bcrypt from 'bcrypt'
// Les enums (Role, Status, Priority) viennent du client généré par Prisma
import { Role, Status, Priority } from '../src/generated/prisma/client.ts'
// On réutilise le client partagé (adaptateur SQLite déjà configuré)
import { prisma } from '../src/lib/prisma.ts'
// Mot de passe commun aux comptes de démo
// Ce n'est pas un secret : ce sont des comptes de démonstration.
const DEMO_PASSWORD = 'Demon1234!'

async function main() {
  // On vide les tables pour que le seed soit rejouable sans doublons.
  // L'ordre compte : on supprime d'abord ce qui dépend des autres.
  await prisma.comment.deleteMany()

  await prisma.ticket.deleteMany()
  await prisma.user.deleteMany()

  // Le mot de passe est haché une seule fois (10 = coût de calcul de bcrypt)
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10)
  // Un compte par rôle (plus un second utilisateur pour tester l'isolation des tickets)
  const admin = await prisma.user.create({
    data: { email: 'admin@hesias.fr', passwordHash, role: Role.ADMIN },
  })
  const tech = await prisma.user.create({
    data: { email: 'tech@hesias.fr', passwordHash, role: Role.TECH },
  })
  // Second technicien : sert à tester qu'on ne reprend pas le ticket d'un autre
  const tech2 = await prisma.user.create({
    data: { email: 'tech2@hesias.fr', passwordHash, role: Role.TECH },
  })
  const alice = await prisma.user.create({
    data: { email: 'alice@hesias.fr', passwordHash, role: Role.USER },
  })
  const bob = await prisma.user.create({
    data: { email: 'bob@hesias.fr', passwordHash, role: Role.USER },
  })

  const test = await prisma.user.create({
    data: { email: 'test@hesias.fr', passwordHash, role: Role.USER },
  })
  // Ticket OUVERT, non assigné : apparaît en premier dans la liste des techniciens
  const t1 = await prisma.ticket.create({
    data: {
      title: 'Le Wi-Fi de la salle Saint-Nectaire coupe',
      description:
        'La connexion tombe toutes les dix minutes pendant les cours.',
      priority: Priority.HAUTE,
      status: Status.OUVERT,
      authorId: alice.id,
    },
  })

  // Ticket EN_COURS, assigné au technicien
  const t2 = await prisma.ticket.create({
    data: {
      title: "L'imprimante du hall ne répond plus",
      description:
        "Elle affiche une erreur de bourrage alors qu'il n'y a pas de papier coincé.",
      priority: Priority.NORMALE,
      status: Status.EN_COURS,
      authorId: bob.id,
      assigneeId: tech.id,
    },
  })

  // Ticket RESOLU : l'auteur peut encore le rouvrir
  const t3 = await prisma.ticket.create({
    data: {
      title: 'Impossible de se connecter au compte Microsoft',
      description: 'Mon mot de passe est refusé depuis ce matin.',
      priority: Priority.NORMALE,
      status: Status.RESOLU,
      authorId: alice.id,
      assigneeId: tech.id,
    },
  })

  // Ticket FERME : plus de commentaire ni de changement de statut possible
  const t4 = await prisma.ticket.create({
    data: {
      title: "Demande d'installation de VS Code",
      description: "Merci d'installer VS Code sur le poste 12.",
      priority: Priority.BASSE,
      status: Status.FERME,
      authorId: bob.id,
      assigneeId: admin.id,
    },
  })

  // Quelques commentaires pour remplir les fils de discussion
  await prisma.comment.createMany({
    data: [
      {
        content: 'Je regarde la borne Wi-Fi dès cet après-midi.',
        authorId: tech.id,
        ticketId: t1.id,
      },
      {
        content: "Merci, c'est surtout vers 10 h que ça coupe.",
        authorId: alice.id,
        ticketId: t1.id,
      },
      {
        content: "J'ai remplacé le tambour, pouvez-vous refaire un essai ?",
        authorId: tech.id,
        ticketId: t2.id,
      },
      {
        content: 'Compte réinitialisé, vous pouvez vous reconnecter.',
        authorId: tech.id,
        ticketId: t3.id,
      },
      {
        content: 'Installation terminée.',
        authorId: admin.id,
        ticketId: t4.id,
      },
    ],
  })

  console.log(
    'Seed terminé. Comptes de démo : admin@hesias.fr, tech@hesias.fr, alice@hesias.fr, bob@hesias.fr',
  )
  console.log(`Mot de passe commun : ${DEMO_PASSWORD}`)
}

main()
  .catch((error) => {
    console.error('Erreur pendant le seed :', error)
    process.exitCode = 1
  })
  // Ferme la connexion à la base dans tous les cas
  .finally(() => prisma.$disconnect())
