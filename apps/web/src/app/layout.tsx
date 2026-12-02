import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/security/AppShell";
import { ThemeProvider } from "@/components/security/ThemeProvider";
import { SpatialProvider } from "@/components/spatial/SpatialProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "AEGIS — Unified Security Operations Console",
  description: "Open-source, self-hosted, forensic-first security operations platform (M0/M1 prototype).",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "AEGIS HUD"
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#141718"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark">
      <body>
        <ThemeProvider>
          <SpatialProvider>
            <AppShell>{children}</AppShell>
          </SpatialProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
