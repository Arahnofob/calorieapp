import { AutoTranslate } from "@/components/i18n/auto-translate";
import { APP_NAME } from "@/lib/app-config";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { PwaRegister } from "@/components/shell/pwa-register";
import { VisualViewportSync } from "@/components/shell/visual-viewport-sync";
import { AppBootGate } from "@/components/shell/app-boot-gate";
import { MotionRoot } from "@/components/motion/motion-primitives";
import { RouteDirectionProvider } from "@/components/motion/route-direction-context";
import "./globals.css";
import "./palettes.css";
import "./ui-styles.css";
import { DEFAULT_PALETTE, PALETTE_BOOT_SCRIPT } from "@/components/theme/palettes";
import { UI_STYLE_BOOT_SCRIPT } from "@/components/theme/ui-style-boot";
import { UiStyleSync } from "@/components/theme/ui-style-sync";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: "Our household calorie and macro tracker with barcode and photo logging.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: APP_NAME,
  },
  formatDetection: {
    telephone: false,
    date: false,
    email: false,
    address: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0d1320" },
    { media: "(prefers-color-scheme: light)", color: "#dce9fb" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark palette-${DEFAULT_PALETTE} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PALETTE_BOOT_SCRIPT + UI_STYLE_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans">
        <ThemeProvider defaultTheme="system">
          <UiStyleSync />
          <MotionRoot>
            <RouteDirectionProvider>
              <PwaRegister />
              <VisualViewportSync />
              <AutoTranslate />
              <AppBootGate>{children}</AppBootGate>
            </RouteDirectionProvider>
          </MotionRoot>
        </ThemeProvider>
      </body>
    </html>
  );
}
