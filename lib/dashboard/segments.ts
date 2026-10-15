// Groupes de clients (dossier initial §9) : une condition SQL sur la carte `c` et le client `cu`,
// partagée par les campagnes et la liste des clients. Toujours dans withMerchant (RLS).
import { sql, type SQL } from "drizzle-orm";

export const SEGMENTS = ["all", "new", "loyal", "near_reward", "reward_ready", "at_risk", "lapsed"] as const;
export type Segment = (typeof SEGMENTS)[number];

export const SEGMENT_LABELS: Record<Segment, string> = {
  all: "Tous les clients",
  new: "Nouveaux (moins de 30 jours)",
  loyal: "Fidèles (3 visites ou plus en 90 jours)",
  near_reward: "Proches d'une récompense",
  reward_ready: "Récompense disponible",
  at_risk: "À risque (absents depuis 30 jours)",
  lapsed: "Perdus de vue (absents depuis 60 jours)",
};

// « Proche » : il manque au plus 20 % de l'objectif de la carte (au moins un tampon).
export function segmentCondition(segment: Segment): SQL {
  switch (segment) {
    case "all":
      return sql`TRUE`;
    case "new":
      return sql`c.created_at >= now() - interval '30 days'`;
    case "loyal":
      return sql`(SELECT count(DISTINCT date_trunc('day', t.created_at)) FROM transactions t
        WHERE t.card_id = c.id AND t.type = 'earn' AND t.voided_at IS NULL AND t.created_at >= now() - interval '90 days') >= 3`;
    case "near_reward":
      return sql`c.balance < c.goal AND c.balance >= c.goal - GREATEST(1, CEIL(c.goal * 0.2))`;
    case "reward_ready":
      return sql`c.balance >= c.goal`;
    case "at_risk":
      return sql`cu.last_visit_at < now() - interval '30 days'`;
    case "lapsed":
      return sql`cu.last_visit_at < now() - interval '60 days'`;
  }
}

// Cartes actives des clients non anonymisés ; `consentOnly` : seuls ceux qui acceptent les offres
// (case non cochée par défaut, CLAUDE.md règle 9) reçoivent un message.
export function audienceCondition(segment: Segment, options: { consentOnly: boolean }): SQL {
  return sql`c.status = 'active' AND cu.deleted_at IS NULL
    ${options.consentOnly ? sql`AND cu.consent_marketing_at IS NOT NULL` : sql``}
    AND ${segmentCondition(segment)}`;
}
