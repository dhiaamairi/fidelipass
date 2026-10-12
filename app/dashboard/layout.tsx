import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Tableau de bord", template: "%s · FidéliPass" },
  robots: { index: false },
};

export default function DashboardRootLayout({ children }: LayoutProps<"/dashboard">) {
  return <div className="flex min-h-dvh flex-1 flex-col bg-canvas">{children}</div>;
}
