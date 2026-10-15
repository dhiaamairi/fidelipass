// Contenu de la page d'accueil. Les cartes montrées sont de vrais modèles de la bibliothèque et
// les messages sont ceux que FidéliPass envoie réellement (messages/fr.json) : la vitrine ne
// promet que ce que le produit fait.
import type { CardState } from "@/lib/card-design/render";
import { BALANCE_CHANGE_MESSAGE } from "@/lib/card-design/texts";
import { DEFAULT_DESIGN, type CardDesign } from "@/lib/card-design/schema";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { DEFAULT_AUTOMATIONS, type AutomationKind } from "@/lib/automations/settings";
import { fillMessage, type MessageContext } from "@/lib/messaging/tokens";
import messages from "@/messages/fr.json";
import type { JourneyStage } from "./journey";

// Métiers qui défilent dans le grand titre (« … pour les barbiers »). Le premier est celui
// affiché sans JavaScript et avec « Réduire les animations ».
export const TRADES = ["barbiers", "cafés", "boulangeries", "snacks", "ongleries", "fleuristes", "pizzerias", "primeurs"];

// Carte d'exemple réduite à ce qu'affiche une carte (bandeau défilant, mosaïque).
export type MiniCardData = { template: string; merchant: string; firstName: string; reward: string; state: CardState };

export type ShowcaseCard = {
  template: string; // identifiant d'un modèle de CARD_TEMPLATES
  title: string;
  text: string;
  merchant: string;
  firstName: string;
  reward: string;
  state: CardState;
};

const BARBER: ShowcaseCard = {
  template: "barbier",
  title: "Barbier",
  text: "Une coupe, un tampon. La coupe offerte arrive au dixième passage.",
  merchant: "Barbier du Marché",
  firstName: "Yanis",
  reward: "Coupe offerte",
  state: { type: "stamps", balance: 7, goal: 10 },
};

const CAFE: ShowcaseCard = {
  template: "cafe",
  title: "Café",
  text: "Un café, un tampon. Le client voit d'un coup d'œil où il en est.",
  merchant: "Café du Centre",
  firstName: "Camille",
  reward: "Un café offert",
  state: { type: "stamps", balance: 4, goal: 8 },
};

// Les deux téléphones de la grande carte noire.
export const HERO_CARDS = { front: BARBER, back: CAFE };

export const SHOWCASE: ShowcaseCard[] = [
  BARBER,
  CAFE,
  {
    template: "pizzeria",
    title: "Pizzeria",
    text: "La photo de votre four en bannière, la pizza offerte en récompense.",
    merchant: "Pizzeria Bella",
    firstName: "Lucas",
    reward: "Une pizza offerte",
    state: { type: "stamps", balance: 5, goal: 8 },
  },
  {
    template: "onglerie",
    title: "Onglerie",
    text: "Des tampons illustrés à votre image, une pose offerte au bout.",
    merchant: "Ongles & Co",
    firstName: "Inès",
    reward: "Une pose offerte",
    state: { type: "stamps", balance: 3, goal: 6 },
  },
  {
    template: "boulangerie",
    title: "Boulangerie",
    text: "Pour les habitués du matin : la viennoiserie offerte, sans carte à oublier.",
    merchant: "Boulangerie du Parc",
    firstName: "Sarah",
    reward: "Une viennoiserie offerte",
    state: { type: "stamps", balance: 6, goal: 10 },
  },
  {
    template: "sushi",
    title: "Sushi",
    text: "Plateaux à emporter ou sur place : un tampon par commande.",
    merchant: "Sushi Maki",
    firstName: "Nora",
    reward: "Un plateau offert",
    state: { type: "stamps", balance: 2, goal: 8 },
  },
  {
    template: "fleuriste",
    title: "Fleuriste",
    text: "Une carte douce, aux couleurs de la boutique, pour les fidèles du bouquet.",
    merchant: "Atelier Fleurs",
    firstName: "Léa",
    reward: "Un bouquet offert",
    state: { type: "stamps", balance: 4, goal: 6 },
  },
  {
    template: "primeur",
    title: "Primeur, en points",
    text: "Des points selon le montant de l'achat, la récompense au palier.",
    merchant: "Le Primeur",
    firstName: "Adam",
    reward: "5 € offerts",
    state: { type: "points", balance: 60, goal: 100 },
  },
];

export function templateDesign(id: string): CardDesign {
  return CARD_TEMPLATES.find((t) => t.id === id)?.design ?? DEFAULT_DESIGN;
}

export type Stat = { value: string; title: string; text: string; tone: "dark" | "light" | "warm" };

// Faits du produit, et un seul chiffre extérieur, avec sa source.
export const STATS: Stat[] = [
  { value: "0 appli", title: "à installer pour vos clients", text: "La carte s'ajoute à Apple Wallet ou Google Wallet, ou reste sur une simple page web.", tone: "dark" },
  { value: "30 s", title: "pour créer sa carte", text: "Prénom et téléphone, et la carte est prête : avec un tampon de bienvenue si vous le voulez.", tone: "light" },
  {
    value: "5 à 25×",
    title: "plus cher d'attirer un client que de le garder",
    text: "Selon les études et les métiers (Harvard Business Review, 2014). Faire revenir coûte moins cher.",
    tone: "dark",
  },
  { value: "30 jours", title: "sans visite, et la relance part seule", text: "Un message arrive sur la carte des clients absents qui ont accepté vos offres.", tone: "light" },
  { value: "1 PIN", title: "par employé", text: "Chaque tampon est signé par celui qui l'a donné, et une activité inhabituelle vous est signalée.", tone: "dark" },
  { value: "100 %", title: "hébergé en Europe", text: "Vos clients ne sont jamais partagés avec un autre commerce. Chacun peut effacer ses données.", tone: "warm" },
];

// kind : l'automatisation (ou la campagne) qui envoie ce message ; pro : réservé à l'offre Pro,
// comme le veut le code (PRO_AUTOMATIONS, fonction « campaigns »), vérifié par les tests.
export type WalletNotice = { kind: AutomationKind | "campaign"; header: string; body: string; title: string; text: string; pro?: boolean };

// Messages Wallet réels (textes par défaut des automatisations), remplis pour un commerce d'exemple.
const EXAMPLE: MessageContext = { firstName: "Léa", merchant: "Café du Centre", reward: "Un café offert", type: "stamps", balance: 1, goal: 8 };
const auto = DEFAULT_AUTOMATIONS;
const notice = (message: { header: string; body: string }, balance: number) => ({
  header: fillMessage(message.header, { ...EXAMPLE, balance }),
  body: fillMessage(message.body, { ...EXAMPLE, balance }),
});
export const NOTICES: WalletNotice[] = [
  { kind: "welcome", ...notice(auto.welcome, 1), title: "Bienvenue", text: "Dès l'inscription, un message rappelle la récompense et le nombre de tampons." },
  { kind: "near_reward", ...notice(auto.near_reward, 7), title: "Presque là", text: "Quand il ne reste qu'un tampon : de quoi donner envie de revenir vite.", pro: true },
  { kind: "reward", ...notice(auto.reward, 8), title: "Récompense", text: "Au dernier tampon, la récompense s'annonce sur la carte du client." },
  { kind: "birthday", ...notice(auto.birthday, 3), title: "Anniversaire", text: "Le jour J à 9 h, une fois par an, aux clients qui ont accepté vos offres.", pro: true },
  { kind: "winback", ...notice(auto.winback, 5), title: "Relance des absents", text: "Après 30, 45, 60 ou 90 jours sans visite : une fois par absence, sans y penser.", pro: true },
  {
    kind: "campaign",
    ...notice({ header: "Double tampon ce week-end", body: "{prenom}, samedi et dimanche, chaque passage compte double ({solde})." }, 4),
    title: "Vos campagnes",
    text: "Un message à vos fidèles, à vos absents ou à tous, deux fois par semaine au plus.",
    pro: true,
  },
];

// Rapport du lundi (email au patron), avec l'objet réellement envoyé.
export const WEEKLY_REPORT = {
  subject: messages.email.weekly_report.subject.replace("{merchant}", EXAMPLE.merchant).replace("{visits}", "48"),
  lines: [
    { label: "Visites", value: "48", hint: "+12 % sur la semaine précédente" },
    { label: "Nouveaux clients", value: "9", hint: "" },
    { label: "Récompenses offertes", value: "5", hint: "" },
    { label: "Clients relancés revenus", value: "3", hint: "" },
    { label: "À relancer", value: "7", hint: "absents depuis 30 jours" },
  ],
};

export type Question = { q: string; a: string };

export const FAQ: Question[] = [
  {
    q: "Mes clients doivent-ils installer une application ?",
    a: "Non. Ils scannent le QR code posé au comptoir, donnent leur prénom et leur téléphone, et la carte s'ajoute à Apple Wallet ou Google Wallet, ou reste sur une page web.",
  },
  {
    q: "De quel matériel ai-je besoin au comptoir ?",
    a: "D'une tablette ou d'un téléphone avec un navigateur. La caméra lit le QR code de la carte ; une douchette USB fonctionne aussi. Chaque employé a son code PIN.",
  },
  {
    q: "Et si internet coupe au comptoir ?",
    a: "La tablette continue de tamponner : les tampons sont gardés dessus (50 au plus) et partent tout seuls au retour du réseau, sans jamais compter deux fois. Les récompenses, elles, attendent le retour d'internet.",
  },
  {
    q: "Quelle différence entre Essentiel et Pro ?",
    a: "Essentiel couvre la carte, le comptoir, le double tampon, les messages de bienvenue et de récompense, les statistiques et le rapport du lundi, jusqu'à 3 employés. Pro ajoute les campagnes, les messages automatiques (presque là, anniversaire, relance des absents), les groupes de clients, les alertes de sécurité, le QR code du comptoir et les employés illimités.",
  },
  {
    q: "Et si un client change de téléphone ?",
    a: "Il retrouve sa carte sur la page de votre commerce avec « J'ai déjà une carte » : un code lui arrive par SMS. Ses tampons sont gardés.",
  },
  {
    q: "Puis-je modifier ma carte et mes règles plus tard ?",
    a: "Oui, à tout moment : modèle, couleurs, récompense, nombre de tampons. Les cartes déjà en cours gardent l'objectif qu'elles avaient.",
  },
  {
    q: "Que se passe-t-il si un paiement échoue ?",
    a: "Le comptoir et les cartes de vos clients continuent de fonctionner. Seul le tableau de bord passe en lecture seule, le temps de mettre à jour le paiement.",
  },
  {
    q: "Les données de mes clients sont-elles protégées ?",
    a: "Elles sont hébergées en Europe et jamais partagées avec un autre commerce. Chaque client peut effacer ses données depuis sa carte ; sans visite pendant 3 ans, elles sont effacées automatiquement.",
  },
];

// Seconde rangée du bandeau qui défile : d'autres métiers, d'autres modèles de la bibliothèque.
export const MORE_CARDS: MiniCardData[] = [
  { template: "glacier", merchant: "Glacier Gelato", firstName: "Emma", reward: "Une glace offerte", state: { type: "stamps", balance: 5, goal: 8 } },
  { template: "spa", merchant: "Spa Sérénité", firstName: "Julie", reward: "Un massage offert", state: { type: "stamps", balance: 3, goal: 6 } },
  { template: "bubble-tea", merchant: "Bubble Time", firstName: "Lina", reward: "Un bubble tea offert", state: { type: "stamps", balance: 6, goal: 9 } },
  { template: "librairie", merchant: "Librairie des Arts", firstName: "Paul", reward: "10 € offerts", state: { type: "points", balance: 70, goal: 100 } },
  { template: "garage", merchant: "Garage du Rond-Point", firstName: "Marc", reward: "Une vidange offerte", state: { type: "stamps", balance: 2, goal: 5 } },
  { template: "cupcakes", merchant: "Sweet Cupcakes", firstName: "Chloé", reward: "Un cupcake offert", state: { type: "stamps", balance: 7, goal: 10 } },
  { template: "coiffure", merchant: "Salon Élégance", firstName: "Sophie", reward: "Un brushing offert", state: { type: "stamps", balance: 3, goal: 8 } },
  { template: "pressing", merchant: "Pressing du Centre", firstName: "Thomas", reward: "Une chemise offerte", state: { type: "stamps", balance: 6, goal: 10 } },
];

// Parcours d'une carte au défilement : les étapes (texte de gauche) et les vrais messages que la
// carte reçoit (bienvenue et récompense de Google Wallet, compteur d'Apple Wallet).
export const JOURNEY = {
  card: CAFE,
  steps: [
    {
      stage: "welcome",
      title: "Le client s'inscrit en 30 secondes",
      text: "Il scanne le QR code du comptoir : sa carte arrive dans son téléphone, avec un message de bienvenue.",
    },
    {
      stage: "stamps",
      title: "À chaque visite, un tampon",
      text: "L'employé scanne la carte et tape son code PIN : le tampon s'imprime aussitôt chez le client.",
    },
    {
      stage: "reward",
      title: "Le dernier tampon offre la récompense",
      text: "Le client est prévenu sur sa carte. Il n'a plus qu'à revenir la chercher.",
    },
  ] satisfies { stage: JourneyStage; title: string; text: string }[],
  welcome: notice(auto.welcome, 1),
  reward: notice(auto.reward, 8),
  stampMessage: BALANCE_CHANGE_MESSAGE,
};
