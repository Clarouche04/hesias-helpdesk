// Mise à jour en direct de la page d'un ticket
const ticketId = Number(document.getElementById('ticket').dataset.id)
const socket = io() // se connecte au serveur ; le cookie du JWT est envoyé automatiquement

// À chaque connexion (et reconnexion), on demande à suivre ce ticket
socket.on('connect', () => {
  socket.emit('ticket:join', ticketId)
})

// Remplace les boutons et le formulaire de commentaire par la version à jour du serveur
async function refreshZones() {
  const response = await fetch(location.href)
  if (!response.ok) return
  const html = await response.text()
  const newPage = new DOMParser().parseFromString(html, 'text/html')

  for (const id of ['actions', 'comment-form']) {
    const fresh = newPage.getElementById(id)
    const old = document.getElementById(id)
    if (fresh && old) old.replaceWith(fresh)
  }
}

// Le statut ou l'assigné a changé
socket.on('ticket:updated', (ticket) => {
  // On reçoit les changements de tous nos tickets : on ne garde que celui de cette page
  if (ticket.id !== ticketId) return

  document.getElementById('ticket-status').textContent = ticket.status
  document.getElementById('ticket-assignee').textContent = ticket.assignee
    ? ticket.assignee.email
    : 'personne'
  refreshZones()
})

// Un nouveau commentaire est arrivé
socket.on('comment:created', (message) => {
  if (message.ticketId !== ticketId) return

  const comment = message.comment
  const list = document.getElementById('comments')

  // Déjà affiché (par exemple le commentaire qu'on vient d'envoyer) : on ne l'ajoute pas deux fois
  if (list.querySelector(`[data-id="${comment.id}"]`)) return

  const item = document.createElement('li')
  item.dataset.id = comment.id

  const author = document.createElement('strong')
  author.textContent = comment.author.email

  const date = document.createElement('span')
  date.textContent = ` (${new Date(comment.createdAt).toLocaleString('fr-FR')})`

  const text = document.createElement('p')
  text.style.whiteSpace = 'pre-wrap'
  text.textContent = comment.content

  item.append(author, date, text)
  list.append(item)

  // On retire le message "Aucun commentaire" et on met le compteur à jour
  const empty = document.getElementById('no-comments')
  if (empty) empty.remove()
  document.getElementById('comment-count').textContent = list.children.length
})
