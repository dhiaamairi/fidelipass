import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { CheckinFlow } from "./checkin-flow";

export const metadata = { title: "Demande de tampon", robots: { index: false } };

// QR du comptoir scanné avec l'appareil photo du téléphone : la demande de tampon part vers la
// tablette, l'employé la valide. Sans carte chez ce commerce, la page propose l'inscription.
export default function CounterQrPage({ params, searchParams }: PageProps<"/q/[slug]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6">
      <Suspense fallback={<PageSpinner />}>
        <CheckinWithParams params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function CheckinWithParams({ params, searchParams }: Pick<PageProps<"/q/[slug]">, "params" | "searchParams">) {
  const { slug } = await params;
  const { t } = await searchParams;
  return <CheckinFlow slug={slug} token={typeof t === "string" ? t : ""} />;
}
