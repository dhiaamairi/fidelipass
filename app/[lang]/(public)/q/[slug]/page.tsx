import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { CheckinFlow } from "./checkin-flow";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("public");
  return { title: t("checkin.meta"), robots: { index: false } };
}

// QR du comptoir scanné avec l'appareil photo du téléphone (`?t=`) ou présentoir NFC touché
// (`?n=`) : la demande de tampon part vers la tablette, l'employé la valide. Sans carte chez ce
// commerce, la page propose l'inscription.
export default function CounterQrPage({ params, searchParams }: PageProps<"/[lang]/q/[slug]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6">
      <Suspense fallback={<PageSpinner />}>
        <CheckinWithParams params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function CheckinWithParams({ params, searchParams }: Pick<PageProps<"/[lang]/q/[slug]">, "params" | "searchParams">) {
  const { slug } = await params;
  const { t, n } = await searchParams;
  const source = typeof n === "string" && n ? ({ method: "nfc", token: n } as const) : ({ method: "counter_qr", token: typeof t === "string" ? t : "" } as const);
  return <CheckinFlow slug={slug} source={source} />;
}
