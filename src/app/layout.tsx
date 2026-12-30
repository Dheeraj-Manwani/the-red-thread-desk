import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/toast";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Red Thread Autoreply",
  description: "Comment-to-DM automation for Red Thread",
  appleWebApp: { capable: true, title: "Red Thread", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#0e0e12" };

/**
 * Runs before the first paint. The page is rendered dark (the default); this takes `dark` off again for people
 * who picked light, and always for customer pages (/go, /f, /p), which stay light for the people who open them.
 */
const themeScript = `try{var d=document.documentElement;var pub=/^\\/(go|f|p)(\\/|$)/.test(location.pathname);if(pub||localStorage.getItem("theme")==="light")d.classList.remove("dark")}catch(e){}`;

/** Shell only. The admin nav lives in (admin)/layout.tsx, so public pages (/go) don't get it. */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full bg-neutral-50 text-neutral-900">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
