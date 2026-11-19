// Erreur "métier" : porte un code HTTP et un message sûr à montrer à l'utilisateur
export class HttpError extends Error {
  status: number

  // (propriété déclarée à la main : "erasableSyntaxOnly" interdit les propriétés de constructeur)
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// 400 : requête mal formée ou données invalides
export class BadRequestError extends HttpError {
  constructor(message = 'Requête invalide') {
    super(400, message)
  }
}

// 401 : pas authentifié (pas de JWT, JWT invalide, mauvais identifiants)
export class UnauthorizedError extends HttpError {
  constructor(message = 'Authentification requise') {
    super(401, message)
  }
}

// 403 : authentifié, mais pas le droit de faire cette action
export class ForbiddenError extends HttpError {
  constructor(message = 'Accès interdit') {
    super(403, message)
  }
}

// 404 : ressource introuvable (ou qu'on ne doit pas révéler)
export class NotFoundError extends HttpError {
  constructor(message = 'Ressource introuvable') {
    super(404, message)
  }
}

// 409 : conflit avec l'état actuel (email déjà pris, transition de statut interdite...)
export class ConflictError extends HttpError {
  constructor(message = "Conflit avec l'état actuel de la ressource") {
    super(409, message)
  }
}
// 429 : trop de requêtes (protection contre le brute-force)
export class TooManyRequestsError extends HttpError {
  constructor(message = 'Trop de tentatives, réessayez plus tard') {
    super(429, message)
  }
}
