// Catalogue complet des messages, chargé côté serveur uniquement (routes, tâches, composants
// serveur). Le navigateur ne reçoit que les messages de sa langue, via I18nProvider.
import frAdmin from "@/messages/fr/admin.json";
import frAutomations from "@/messages/fr/automations.json";
import frCommon from "@/messages/fr/common.json";
import frCounter from "@/messages/fr/counter.json";
import frDashboard from "@/messages/fr/dashboard.json";
import frEditor from "@/messages/fr/editor.json";
import frErrors from "@/messages/fr/errors.json";
import frFallback from "@/messages/fr/fallback.json";
import frHelp from "@/messages/fr/help.json";
import frHome from "@/messages/fr/home.json";
import frLegal from "@/messages/fr/legal.json";
import frNotifications from "@/messages/fr/notifications.json";
import frPublic from "@/messages/fr/public.json";
import frValidation from "@/messages/fr/validation.json";
import enAdmin from "@/messages/en/admin.json";
import enAutomations from "@/messages/en/automations.json";
import enCommon from "@/messages/en/common.json";
import enCounter from "@/messages/en/counter.json";
import enDashboard from "@/messages/en/dashboard.json";
import enEditor from "@/messages/en/editor.json";
import enErrors from "@/messages/en/errors.json";
import enFallback from "@/messages/en/fallback.json";
import enHelp from "@/messages/en/help.json";
import enHome from "@/messages/en/home.json";
import enLegal from "@/messages/en/legal.json";
import enNotifications from "@/messages/en/notifications.json";
import enPublic from "@/messages/en/public.json";
import enValidation from "@/messages/en/validation.json";
import itAdmin from "@/messages/it/admin.json";
import itAutomations from "@/messages/it/automations.json";
import itCommon from "@/messages/it/common.json";
import itCounter from "@/messages/it/counter.json";
import itDashboard from "@/messages/it/dashboard.json";
import itEditor from "@/messages/it/editor.json";
import itErrors from "@/messages/it/errors.json";
import itFallback from "@/messages/it/fallback.json";
import itHelp from "@/messages/it/help.json";
import itHome from "@/messages/it/home.json";
import itLegal from "@/messages/it/legal.json";
import itNotifications from "@/messages/it/notifications.json";
import itPublic from "@/messages/it/public.json";
import itValidation from "@/messages/it/validation.json";
import deAdmin from "@/messages/de/admin.json";
import deAutomations from "@/messages/de/automations.json";
import deCommon from "@/messages/de/common.json";
import deCounter from "@/messages/de/counter.json";
import deDashboard from "@/messages/de/dashboard.json";
import deEditor from "@/messages/de/editor.json";
import deErrors from "@/messages/de/errors.json";
import deFallback from "@/messages/de/fallback.json";
import deHelp from "@/messages/de/help.json";
import deHome from "@/messages/de/home.json";
import deLegal from "@/messages/de/legal.json";
import deNotifications from "@/messages/de/notifications.json";
import dePublic from "@/messages/de/public.json";
import deValidation from "@/messages/de/validation.json";
import nlAdmin from "@/messages/nl/admin.json";
import nlAutomations from "@/messages/nl/automations.json";
import nlCommon from "@/messages/nl/common.json";
import nlCounter from "@/messages/nl/counter.json";
import nlDashboard from "@/messages/nl/dashboard.json";
import nlEditor from "@/messages/nl/editor.json";
import nlErrors from "@/messages/nl/errors.json";
import nlFallback from "@/messages/nl/fallback.json";
import nlHelp from "@/messages/nl/help.json";
import nlHome from "@/messages/nl/home.json";
import nlLegal from "@/messages/nl/legal.json";
import nlNotifications from "@/messages/nl/notifications.json";
import nlPublic from "@/messages/nl/public.json";
import nlValidation from "@/messages/nl/validation.json";
import { DEFAULT_LOCALE, type Locale } from "./config";
import { createTranslator, type Translator } from "./translator";
import type { Catalog, Messages, Namespace } from "./types";

// Chaque langue doit avoir la même forme que le français : une clé manquante casse le typage.
const CATALOGS: Record<Locale, Catalog> = {
  fr: { admin: frAdmin, automations: frAutomations, common: frCommon, counter: frCounter, dashboard: frDashboard, editor: frEditor, errors: frErrors, fallback: frFallback, help: frHelp, home: frHome, legal: frLegal, notifications: frNotifications, public: frPublic, validation: frValidation, },
  en: { admin: enAdmin, automations: enAutomations, common: enCommon, counter: enCounter, dashboard: enDashboard, editor: enEditor, errors: enErrors, fallback: enFallback, help: enHelp, home: enHome, legal: enLegal, notifications: enNotifications, public: enPublic, validation: enValidation, },
  it: { admin: itAdmin, automations: itAutomations, common: itCommon, counter: itCounter, dashboard: itDashboard, editor: itEditor, errors: itErrors, fallback: itFallback, help: itHelp, home: itHome, legal: itLegal, notifications: itNotifications, public: itPublic, validation: itValidation, },
  de: { admin: deAdmin, automations: deAutomations, common: deCommon, counter: deCounter, dashboard: deDashboard, editor: deEditor, errors: deErrors, fallback: deFallback, help: deHelp, home: deHome, legal: deLegal, notifications: deNotifications, public: dePublic, validation: deValidation, },
  nl: { admin: nlAdmin, automations: nlAutomations, common: nlCommon, counter: nlCounter, dashboard: nlDashboard, editor: nlEditor, errors: nlErrors, fallback: nlFallback, help: nlHelp, home: nlHome, legal: nlLegal, notifications: nlNotifications, public: nlPublic, validation: nlValidation, },
};

export function getCatalog(locale: Locale): Catalog {
  return CATALOGS[locale];
}

export function translator<NS extends Namespace>(locale: Locale, namespace: NS): Translator<NS> {
  return createTranslator(locale, namespace, CATALOGS[locale][namespace], CATALOGS[DEFAULT_LOCALE][namespace]);
}

// Messages à transmettre au navigateur (I18nProvider) : seulement les espaces de noms utiles.
export function pickMessages(locale: Locale, namespaces: readonly Namespace[]): Messages {
  const catalog = CATALOGS[locale];
  return Object.fromEntries(namespaces.map((namespace) => [namespace, catalog[namespace]])) as Messages;
}
