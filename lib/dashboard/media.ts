// Images du commerçant (logo, bannière, photo de fond de la carte) : stockées dans PostgreSQL (table media, RLS),
// servies publiquement par une route qui déduit le commerce du slug. Le navigateur du patron les
// recadre et les réduit avant l'envoi ; ici, on vérifie le format réel, le poids et les dimensions.
import { createHash } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { designMediaIds, type CardDesign } from "@/lib/card-design/schema";
import { findMerchantBySlug } from "@/lib/db/admin";
import { auditLogs, media } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { imageInfo, type ImageInfo } from "@/lib/media/image-info";

export type MediaKind = "logo" | "banner" | "backdrop";

const RULES: Record<MediaKind, { maxBytes: number; check: (i: ImageInfo) => string | null }> = {
  logo: {
    maxBytes: 512 * 1024,
    check: (i) => (i.width < 64 || i.height < 64 ? "Logo trop petit (64 px minimum)" : i.width > 2048 || i.height > 2048 ? "Logo trop grand (2048 px maximum)" : null),
  },
  banner: {
    maxBytes: 1024 * 1024,
    check: (i) => {
      const ratio = i.width / i.height;
      if (i.width < 750 || i.height < 240) return "Bannière trop petite (750 × 246 px minimum)";
      if (i.width > 2400 || i.height > 800) return "Bannière trop grande (2400 × 800 px maximum)";
      return ratio < 2.6 || ratio > 3.5 ? "Bannière au format 3:1 attendue" : null;
    },
  },
  // Photo de toute la carte, en portrait (2:3), recadrée dans le navigateur.
  backdrop: {
    maxBytes: 1024 * 1024,
    check: (i) => {
      const ratio = i.width / i.height;
      if (i.width < 540 || i.height < 810) return "Photo trop petite (540 × 810 px minimum)";
      if (i.width > 1600 || i.height > 2400) return "Photo trop grande (1600 × 2400 px maximum)";
      return ratio < 0.55 || ratio > 0.8 ? "Photo au format portrait 2:3 attendue" : null;
    },
  },
};

function invalid(path: string, message: string): ApiError {
  return new ApiError(400, "INVALID_INPUT", { fields: [{ path, message }] });
}

export async function uploadMedia(merchantId: string, userId: string, input: { kind: MediaKind; data: string }) {
  const bytes = Buffer.from(input.data, "base64");
  const rules = RULES[input.kind];
  if (bytes.length === 0) throw invalid("data", "Image vide");
  if (bytes.length > rules.maxBytes) throw invalid("data", `Image trop lourde (${Math.round(rules.maxBytes / 1024)} Ko maximum)`);
  const info = imageInfo(bytes);
  if (!info) throw invalid("data", "Image PNG ou JPEG attendue");
  const issue = rules.check(info);
  if (issue) throw invalid("data", issue);

  return withMerchant(merchantId, async (tx) => {
    const [row] = await tx
      .insert(media)
      .values({
        merchantId,
        kind: input.kind,
        contentType: info.contentType,
        width: info.width,
        height: info.height,
        bytes,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      })
      .returning({ id: media.id, kind: media.kind, width: media.width, height: media.height });
    await tx.insert(auditLogs).values({ merchantId, actor: `owner:${userId}`, action: "media.upload", target: `media:${row?.id}`, metadata: { kind: input.kind } });
    return row;
  });
}

// Route publique : le slug donne le commerce (recherche hors RLS autorisée), puis lecture sous RLS.
export async function getPublicMedia(slug: string, id: string): Promise<{ contentType: string; bytes: Buffer; sha256: string }> {
  const merchant = await findMerchantBySlug(slug);
  if (!merchant) throw new ApiError(404, "MEDIA_NOT_FOUND");
  const row = await withMerchant(merchant.merchantId, async (tx) => {
    const [found] = await tx.select({ contentType: media.contentType, bytes: media.bytes, sha256: media.sha256 }).from(media).where(eq(media.id, id));
    return found;
  });
  if (!row) throw new ApiError(404, "MEDIA_NOT_FOUND");
  return row;
}

// Un design ne peut citer que des images de ce commerce, et du bon type (RLS : les autres sont invisibles).
export async function assertDesignMedia(tx: Tx, design: CardDesign): Promise<void> {
  const { banner, logo, backdrop } = designMediaIds(design);
  const ids = [banner, logo, backdrop].filter((id): id is string => id !== null);
  if (ids.length === 0) return;
  const rows = await tx.select({ id: media.id, kind: media.kind }).from(media).where(inArray(media.id, ids));
  const kindOf = new Map(rows.map((r) => [r.id, r.kind]));
  if (banner && kindOf.get(banner) !== "banner") throw invalid("design.banner.mediaId", "Bannière introuvable, envoyez-la à nouveau");
  if (logo && kindOf.get(logo) !== "logo") throw invalid("design.logo.mediaId", "Logo introuvable, envoyez-le à nouveau");
  if (backdrop && kindOf.get(backdrop) !== "backdrop") throw invalid("design.backdrop.mediaId", "Photo de fond introuvable, envoyez-la à nouveau");
}

// Octets des images d'un design, pour dessiner les cartes Wallet (dans la transaction du commerce).
export async function loadDesignMedia(tx: Tx, design: CardDesign): Promise<{ banner: StoredImage | null; logo: StoredImage | null; backdrop: StoredImage | null }> {
  const { banner, logo, backdrop } = designMediaIds(design);
  const ids = [banner, logo, backdrop].filter((id): id is string => id !== null);
  if (ids.length === 0) return { banner: null, logo: null, backdrop: null };
  const rows = await tx
    .select({ id: media.id, kind: media.kind, contentType: media.contentType, bytes: media.bytes, width: media.width, height: media.height })
    .from(media)
    .where(inArray(media.id, ids));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const pick = (id: string | null, kind: MediaKind) => {
    const row = id ? byId.get(id) : undefined;
    return row && row.kind === kind ? { contentType: row.contentType, bytes: row.bytes, width: row.width, height: row.height } : null;
  };
  return { banner: pick(banner, "banner"), logo: pick(logo, "logo"), backdrop: pick(backdrop, "backdrop") };
}

export type StoredImage = { contentType: string; bytes: Buffer; width: number; height: number };
