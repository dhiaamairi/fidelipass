// Usage : npm run dev:auth   (dans un second terminal, à côté de npm run dev)
// Connexion du patron en local sans compte Supabase. Dans .env.local :
//   NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
//   NEXT_PUBLIC_SUPABASE_ANON_KEY=cle-locale        (valeur quelconque)
// Le lien magique s'affiche ici au lieu d'arriver par email : ouvrez-le dans le même navigateur.
import { createDevAuthServer } from "./dev-auth/server";
import { DEMO } from "./seed/demo-account";

const PORT = 54321; // port de Supabase en local (supabase start)

if (process.env.NODE_ENV === "production") {
  console.error("Le serveur de connexion local est interdit en production.");
  process.exit(1);
}

const appOrigin = new URL(process.env.APP_URL || "http://localhost:3000").origin;
const server = createDevAuthServer({
  users: { [DEMO.ownerEmail]: DEMO.ownerUserId },
  appOrigin,
  onMagicLink: (email, link) => console.log(`\nLien de connexion pour ${email} :\n${link}\n`),
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Connexion locale prête sur http://localhost:${PORT} (pour ${appOrigin}).`);
  console.log(`Compte de démo : ${DEMO.ownerEmail}. Ctrl+C pour arrêter.`);
});
