"use client";

import "./globals.css";
import { ExclamationTriangleIcon } from "@/components/icons";
import { Button, EmptyState } from "@/components/ui";

// Erreur dans la mise en page racine : cette page remplace tout le document (html et body).
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="fr" className="h-full">
      <body className="flex min-h-full flex-col bg-canvas">
        <title>Un problème est survenu · FidéliPass</title>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4">
          <EmptyState
            icon={<ExclamationTriangleIcon />}
            tone="danger"
            title="Un problème est survenu"
            action={
              <Button size="lg" className="rounded-full px-7" onClick={retry}>
                Réessayer
              </Button>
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
      </body>
    </html>
  );
}
