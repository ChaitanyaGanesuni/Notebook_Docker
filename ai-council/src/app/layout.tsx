import type { Metadata, Viewport } from "next";
import { Pwa } from "@/components/pwa";
import { Shell } from "@/components/shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "AI Council", template: "%s | AI Council" },
  description: "Your personal board of experts, simulated by AI. They study a decision, argue it out, vote and hand you a plan.",
  applicationName: "AI Council",
  appleWebApp: { capable: true, title: "AI Council", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
  robots: { index: false, follow: false },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#06191b",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Every page shows this person's own data, so nothing is rendered ahead of time.
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
        <Pwa />
      </body>
    </html>
  );
}
