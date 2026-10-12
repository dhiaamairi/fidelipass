import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Comptoir",
  manifest: "/counter.webmanifest",
  // Barre d'état transparente : la caméra occupe tout l'écran une fois l'app installée.
  appleWebApp: { capable: true, title: "Comptoir", statusBarStyle: "black-translucent" },
  robots: { index: false },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
  // Tablette posée au comptoir : pas de zoom accidentel pendant le service.
  maximumScale: 1,
  userScalable: false,
};

// Le comptoir est toujours sombre (caméra plein écran, pavé façon écran de verrouillage).
export default function CounterLayout({ children }: LayoutProps<"/counter">) {
  return <div className="scheme-dark flex min-h-dvh flex-1 flex-col bg-canvas text-ink">{children}</div>;
}
