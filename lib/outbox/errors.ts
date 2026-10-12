// Échec définitif d'un événement (contenu invalide, type inconnu, refus définitif du fournisseur) :
// l'événement passe en failed sans nouvel essai.
export class PermanentOutboxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermanentOutboxError";
  }
}
