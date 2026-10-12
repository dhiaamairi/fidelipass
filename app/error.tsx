"use client";

import Link from "next/link";
import { ExclamationTriangleIcon } from "@/components/icons";
import { Button, buttonClass, EmptyState } from "@/components/ui";

// Erreur inattendue pendant l'affichage d'une page. Le détail technique reste côté serveur
// (journal et Sentry) ; on n'affiche que la référence, utile au support.
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4">
      <EmptyState
        icon={<ExclamationTriangleIcon />}
        tone="danger"
        title="Un problème est survenu"
        action={
          <>
            <Button size="lg" className="rounded-full px-7" onClick={retry}>
              Réessayer
            </Button>
            <Link href="/" className={buttonClass("ghost")}>
              Accueil FidéliPass
            </Link>
          </>
        }
      >
        Réessayez dans un instant.
        {error.digest ? (
          <>
            {" "}
            Référence pour le support : <span className="font-mono text-ink">{error.digest}</span>
          </>
        ) : null}
      </EmptyState>
    </main>
  );
}
