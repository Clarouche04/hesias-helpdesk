// Mise à jour en direct de la liste des tickets
const socket = io()

// Statut sélectionné dans le filtre ("" = tous)
const filter = document.getElementById('tickets').dataset.filter

// Ajoute une cellule à une ligne du tableau
function addCell(row, text, className) {
  const cell = document.createElement('td')
  cell.textContent = text
  if (className) cell.className = className
  row.append(cell)
  return cell
}

// Construit la ligne d'un ticket (mêmes colonnes que dans index.ejs)
function buildRow(ticket) {
  const row = document.createElement('tr')
  row.dataset.id = ticket.id

  addCell(row, ticket.id)

  const titleCell = addCell(row, '')
  const link = document.createElement('a')
  link.href = `/tickets/${ticket.id}`
  link.textContent = ticket.title
  titleCell.append(link)

  addCell(row, ticket.priority)
  addCell(row, ticket.status, 'cell-status')
  addCell(row, ticket.assignee ? ticket.assignee.email : '-', 'cell-assignee')
  addCell(row, ticket._count.comments, 'cell-comments')
  addCell(row, new Date(ticket.createdAt).toLocaleString('fr-FR'))
  return row
}

// Nouveau ticket (reçu seulement par les techniciens et l'admin)
socket.on('ticket:created', (ticket) => {
  // Si un filtre est actif et ne correspond pas, on n'affiche rien
  if (filter && filter !== ticket.status) return

  const body = document.getElementById('tickets-body')
  if (!body) {
    // La liste était vide : il n'y a pas encore de tableau, on recharge la page
    location.reload()
    return
  }
  body.prepend(buildRow(ticket))
})

// Statut ou assigné modifié
socket.on('ticket:updated', (ticket) => {
  const row = document.querySelector(`tr[data-id="${ticket.id}"]`)
  if (!row) return

  // Le ticket ne correspond plus au filtre : on retire sa ligne
  if (filter && filter !== ticket.status) {
    row.remove()
    return
  }

  row.querySelector('.cell-status').textContent = ticket.status
  row.querySelector('.cell-assignee').textContent = ticket.assignee
    ? ticket.assignee.email
    : '-'
  row.querySelector('.cell-comments').textContent = ticket._count.comments
})

// Nouveau commentaire : le compteur de la ligne augmente
socket.on('comment:created', (message) => {
  const row = document.querySelector(`tr[data-id="${message.ticketId}"]`)
  if (!row) return

  const cell = row.querySelector('.cell-comments')
  cell.textContent = Number(cell.textContent) + 1
})
