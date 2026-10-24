"use client";

// Images du commerce dans l'éditeur : la photo de bannière (ou de fond de carte) est cadrée par le
// patron (glisser, zoomer) puis redessinée à son format (bandeau Apple @3x, ou portrait 2:3) ; le
// logo est réduit. Tout se fait dans le navigateur avant l'envoi : le serveur ne reçoit que des
// images au bon format.
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Sheet, SheetHeader, useSheet } from "@/components/sheet";
import { Alert, Button, Slider } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import {
  BACKDROP_MAX_BYTES,
  BACKDROP_SIZE,
  BANNER_MAX_BYTES,
  BANNER_SIZE,
  base64Bytes,
  CENTERED,
  coverSource,
  dataUrlBase64,
  dragFocus,
  LOGO_MAX_BYTES,
  LOGO_SIDES,
  logoSize,
  logoTooSmall,
  type Focus,
  type Size,
} from "@/lib/client/card-editor";
import { clientTranslator, useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/types";
import { formatNumber } from "@/lib/i18n/format";

// Préparation de l'image dans le navigateur (après un choix de fichier) : messages de la page.
const imageText = () => clientTranslator("editor");

type PhotoKind = "banner" | "backdrop";
type Uploaded = { id: string; kind: "logo" | PhotoKind; width: number; height: number };

// Format de chaque photo cadrée : taille envoyée, poids maximal, cadre affiché pendant le cadrage.
// Textes : editor.json, section images.
const PHOTO: Record<PhotoKind, { size: Size; maxBytes: number; frame: string; title: MessageKey<"editor">; subtitle: MessageKey<"editor">; label: MessageKey<"editor"> }> = {
  banner: {
    size: BANNER_SIZE,
    maxBytes: BANNER_MAX_BYTES,
    frame: "aspect-[1125/369] w-full",
    title: "images.crop",
    subtitle: "images.cropHint",
    label: "images.bannerPhoto",
  },
  backdrop: {
    size: BACKDROP_SIZE,
    maxBytes: BACKDROP_MAX_BYTES,
    frame: "mx-auto aspect-[2/3] w-full max-w-[16rem]",
    title: "images.cropBackdrop",
    subtitle: "images.cropBackdropHint",
    label: "images.backdropPhoto",
  },
};

async function readImage(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file); // orientation EXIF appliquée par le navigateur
  } catch {
    throw new Error(imageText()("images.unreadableChoose"));
  }
}

function canvasOf(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error(imageText()("images.noCanvas"));
  context.imageSmoothingQuality = "high";
  return context;
}

function drawPhoto(context: CanvasRenderingContext2D, image: ImageBitmap, focus: Focus, size: Size) {
  const { sx, sy, sw, sh } = coverSource(image, size, focus);
  context.drawImage(image, sx, sy, sw, sh, 0, 0, size.width, size.height);
}

// Photo en JPEG : qualité réduite par paliers jusqu'à passer sous la limite du serveur.
function photoData(image: ImageBitmap, focus: Focus, kind: PhotoKind): string {
  const { size, maxBytes } = PHOTO[kind];
  const context = canvasOf(size.width, size.height);
  drawPhoto(context, image, focus, size);
  for (const quality of [0.86, 0.78, 0.7, 0.6, 0.5]) {
    const data = dataUrlBase64(context.canvas.toDataURL("image/jpeg", quality));
    if (base64Bytes(data) <= maxBytes) return data;
  }
  throw new Error(imageText()("images.tooDetailed"));
}

// Logo en PNG (la transparence est gardée), réduit par paliers jusqu'à passer sous la limite.
function logoData(image: ImageBitmap): string {
  if (logoTooSmall(image)) throw new Error(imageText()("images.logoTooSmall"));
  for (const side of LOGO_SIDES) {
    const size = logoSize(image, side);
    const context = canvasOf(size.width, size.height);
    context.drawImage(image, 0, 0, size.width, size.height);
    const data = dataUrlBase64(context.canvas.toDataURL("image/png"));
    if (base64Bytes(data) <= LOGO_MAX_BYTES) return data;
  }
  throw new Error(imageText()("images.logoTooHeavy"));
}

// Refus du serveur : son message ; préparation impossible dans le navigateur : notre explication.
function messageOf(error: unknown): string {
  if (error instanceof ApiClientError) return errorText(error);
  return error instanceof Error ? error.message : errorText(error);
}

function upload(kind: "logo" | PhotoKind, data: string) {
  return api<Uploaded>("/api/v1/dashboard/media", { method: "POST", body: { kind, data } });
}

// Bouton qui ouvre le sélecteur de fichiers (photothèque ou appareil photo sur téléphone).
function FilePicker({ label, disabled, loading, onFile, variant = "secondary" }: { label: string; disabled: boolean; loading?: boolean; onFile: (file: File) => void; variant?: "primary" | "secondary" }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant={variant} disabled={disabled} loading={loading} onClick={() => input.current?.click()}>
        {label}
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/heic,image/heif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // la même photo peut être choisie à nouveau
          if (file) onFile(file);
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------------
// Photo de la bannière ou du fond de la carte
// ---------------------------------------------------------------------
export function BannerUpload(props: { label: string; disabled: boolean; onUploaded: (mediaId: string) => void; overlay: ReactNode; dim: number }) {
  return <PhotoUpload kind="banner" {...props} />;
}

export function BackdropUpload(props: { label: string; disabled: boolean; onUploaded: (mediaId: string) => void; dim: number }) {
  return <PhotoUpload kind="backdrop" overlay={null} {...props} />;
}

function PhotoUpload({
  kind,
  label,
  disabled,
  onUploaded,
  overlay,
  dim,
}: {
  kind: PhotoKind;
  label: string;
  disabled: boolean;
  onUploaded: (mediaId: string) => void;
  overlay: ReactNode; // tampons dessinés par-dessus, pour cadrer en connaissance de cause
  dim: number;
}) {
  const t = useT("editor");
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(file: File) {
    setError(null);
    try {
      setImage(await readImage(file));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("images.unreadable"));
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <FilePicker label={label} disabled={disabled} onFile={(file) => void choose(file)} variant="primary" />
      </div>
      {error && <Alert>{error}</Alert>}
      {image && (
        <Sheet label={t(PHOTO[kind].title)} onClosed={() => setImage(null)}>
          <PhotoCropper
            kind={kind}
            image={image}
            overlay={overlay}
            dim={dim}
            onUploaded={(id) => {
              onUploaded(id);
            }}
          />
        </Sheet>
      )}
    </div>
  );
}

function PhotoCropper({ kind, image, overlay, dim, onUploaded }: { kind: PhotoKind; image: ImageBitmap; overlay: ReactNode; dim: number; onUploaded: (mediaId: string) => void }) {
  const t = useT("editor");
  const dashboard = useT("dashboard");
  const photo = PHOTO[kind];
  const { close } = useSheet();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const [focus, setFocus] = useState<Focus>(CENTERED);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.imageSmoothingQuality = "high";
    drawPhoto(context, image, focus, photo.size);
  }, [image, focus, photo.size]);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const shown = event.currentTarget.getBoundingClientRect().width;
    setFocus((f) => dragFocus(f, image, photo.size, shown, event.clientX - current.x, event.clientY - current.y));
    drag.current = { ...current, x: event.clientX, y: event.clientY };
  }
  const release = () => {
    drag.current = null;
  };

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const uploaded = await upload(kind, photoData(image, focus, kind));
      onUploaded(uploaded.id);
      close();
    } catch (caught) {
      setError(messageOf(caught));
      setSaving(false);
    }
  }

  return (
    <>
      <SheetHeader title={t(photo.title)} subtitle={t(photo.subtitle)} />
      <div className="flex flex-col gap-5 overflow-y-auto px-5 pb-5">
        <div
          className={`relative ${photo.frame} cursor-grab touch-none overflow-hidden rounded-xl bg-fill select-none active:cursor-grabbing`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <canvas ref={canvas} width={photo.size.width} height={photo.size.height} className="absolute inset-0 size-full" aria-label={t(photo.label)} role="img" />
          {dim > 0 && <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundColor: `rgb(0 0 0 / ${dim})` }} />}
          {overlay && (
            <div aria-hidden className="pointer-events-none absolute inset-0 opacity-90">
              {overlay}
            </div>
          )}
        </div>
        <Slider
          label={t("images.zoom")}
          valueLabel={formatNumber(t.locale, focus.zoom, { style: "percent", maximumFractionDigits: 0 })}
          min={1}
          max={3}
          step={0.01}
          value={focus.zoom}
          onChange={(e) => setFocus((f) => ({ ...f, zoom: Number(e.target.value) }))}
        />
        {error && <Alert>{error}</Alert>}
        <div className="flex gap-3">
          <Button variant="secondary" size="lg" className="flex-1" onClick={close} disabled={saving}>
            {dashboard("actions.cancel")}
          </Button>
          <Button size="lg" className="flex-1" onClick={() => void save()} loading={saving}>
            {t("images.usePhoto")}
          </Button>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------
// Logo
// ---------------------------------------------------------------------
export function LogoUpload({ label, disabled, onUploaded }: { label: string; disabled: boolean; onUploaded: (mediaId: string) => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(file: File) {
    setLoading(true);
    setError(null);
    try {
      const image = await readImage(file);
      const uploaded = await upload("logo", logoData(image));
      onUploaded(uploaded.id);
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <FilePicker label={label} disabled={disabled} loading={loading} onFile={(file) => void choose(file)} variant="primary" />
      </div>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
