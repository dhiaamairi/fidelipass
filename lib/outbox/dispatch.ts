// Traitement de l'outbox : implémenté à l'étape 4 (SPEC §7.2).
// Appelé via after() juste après la réponse d'une route qui a écrit dans l'outbox.
export async function dispatchOutboxSoon(): Promise<void> {}
