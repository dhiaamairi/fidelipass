// Messagerie de l'adresse saisie, pour un bouton « Ouvrir Gmail » après l'envoi du code : le patron
// n'a pas à chercher l'email. Seulement les grandes messageries web (sur téléphone, Gmail et Outlook
// ouvrent leur application) ; une autre adresse n'a pas de bouton.
type MailApp = { name: string; url: string };

const APPS: { name: string; url: string; domains: string[] }[] = [
  { name: "Gmail", url: "https://mail.google.com/mail/u/0/#inbox", domains: ["gmail.com", "googlemail.com"] },
  {
    name: "Outlook",
    url: "https://outlook.live.com/mail/",
    domains: ["outlook.com", "outlook.fr", "outlook.be", "outlook.de", "outlook.it", "hotmail.com", "hotmail.fr", "hotmail.be", "hotmail.de", "hotmail.it", "live.com", "live.fr", "live.be", "live.nl", "msn.com"],
  },
  { name: "Yahoo Mail", url: "https://mail.yahoo.com/", domains: ["yahoo.com", "yahoo.fr", "yahoo.de", "yahoo.it", "ymail.com"] },
  { name: "iCloud Mail", url: "https://www.icloud.com/mail", domains: ["icloud.com", "me.com", "mac.com"] },
  { name: "Mail Orange", url: "https://messagerie.orange.fr/", domains: ["orange.fr", "wanadoo.fr"] },
  { name: "SFR Mail", url: "https://webmail.sfr.fr/", domains: ["sfr.fr", "neuf.fr"] },
  { name: "Free", url: "https://zimbra.free.fr/", domains: ["free.fr"] },
  { name: "La Poste", url: "https://www.laposte.net/", domains: ["laposte.net"] },
  { name: "Proton Mail", url: "https://mail.proton.me/", domains: ["proton.me", "protonmail.com"] },
  { name: "GMX", url: "https://www.gmx.net/", domains: ["gmx.de", "gmx.net", "gmx.fr", "gmx.com"] },
  { name: "WEB.DE", url: "https://web.de/", domains: ["web.de"] },
];

export function mailAppFor(email: string): MailApp | null {
  const domain = email.trim().toLowerCase().split("@")[1] ?? "";
  const app = APPS.find((a) => a.domains.includes(domain));
  return app ? { name: app.name, url: app.url } : null;
}
