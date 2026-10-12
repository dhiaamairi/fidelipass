import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Comptoir",
  manifest: "/counter.webmanifest",
  appleWebApp: { capable: true, title: "Comptoir", statusBarStyle: "default" },
  robots: { index: false },
};

export const viewport: Viewport = {
  themeColor: "#1f3a5f",
  // Tablette posée au comptoir : pas de zoom accidentel pendant le service.
  maximumScale: 1,
  userScalable: false,
};

export default function CounterLayout({ children }: LayoutProps<"/counter">) {
  return <div className="flex min-h-dvh flex-1 flex-col bg-canvas">{children}</div>;
}
