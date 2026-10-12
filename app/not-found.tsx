import Link from "next/link";
import { SignpostIcon } from "@/components/icons";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { buttonClass, EmptyState } from "@/components/ui";

export const metadata = { title: "Page introuvable" };

// Toute adresse inconnue (et tout notFound()) : on dit où l'on est et on propose une sortie.
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4">
        <EmptyState
          icon={<SignpostIcon />}
          title="Page introuvable"
          action={
            <Link href="/" className={`${buttonClass("primary", "lg")} rounded-full px-7`}>
              Accueil FidéliPass
            </Link>
          }
        >
          Le lien est peut-être incomplet. Pour retrouver votre carte de fidélité, scannez à nouveau le QR code du commerce.
        </EmptyState>
      </main>
      <SiteFooter />
    </>
  );
}
