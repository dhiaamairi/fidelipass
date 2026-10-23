// Génère une paire de clés VAPID pour les notifications web de la carte (npm run push:keys).
// À faire UNE fois : changer de clés coupe tous les abonnements existants. Les valeurs vont dans
// les variables d'environnement (Vercel, .env.local), jamais dans Git.
import webpush from "web-push";

const keys = webpush.generateVAPIDKeys();
console.info(`VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.info(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
console.info("VAPID_SUBJECT=mailto:votre-adresse@exemple.fr");
