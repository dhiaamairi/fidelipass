// Matrice des rôles (dossier initial, §10). MVP : le tableau de bord n'est ouvert qu'au
// propriétaire (session Supabase) ; manager et employé agissent au comptoir.
import { ApiError } from "@/lib/api/errors";

export type Role = "owner" | "manager" | "staff";

const PERMISSIONS = {
  "transactions:create": ["owner", "manager", "staff"],
  "transactions:void_old": ["owner", "manager"],
  "stats:read": ["owner", "manager"],
  "customers:read": ["owner", "manager"],
  "customers:adjust": ["owner", "manager"],
  "customers:delete": ["owner"],
  "customers:export": ["owner"],
  "program:read": ["owner", "manager"],
  "program:update": ["owner"],
  "campaigns:send": ["owner", "manager"],
  "staff:manage": ["owner"],
  "stores:manage": ["owner"],
  "devices:manage": ["owner"],
  "billing:manage": ["owner"],
  "merchant:update": ["owner"],
  "automations:manage": ["owner"],
  "alerts:read": ["owner", "manager"],
  "gift_cards:read": ["owner", "manager"],
  "gift_cards:manage": ["owner"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export function assertCan(role: Role, permission: Permission): void {
  if (!can(role, permission)) throw new ApiError(403, "FORBIDDEN");
}
