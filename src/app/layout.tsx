import type { Metadata, Viewport } from "next";
import { Anek_Devanagari, Anek_Latin } from "next/font/google";
import { TopLoader } from "@/components/top-loader";
import { Toaster } from "@/components/toast";
import "./globals.css";

const anek = Anek_Latin({ variable: "--font-anek", subsets: ["latin", "latin-ext"], axes: ["wdth"] });
/** The same family for names and messages in Hindi. Only downloaded on a page that has some. */
const anekHindi = Anek_Devanagari({ variable: "--font-anek-hindi", subsets: ["devanagari"], preload: false });

export const metadata: Metadata = {
  title: "Red Thread Autoreply",
  description: "Comment-to-DM automation for Red Thread",
  appleWebApp: { capable: true, title: "Red Thread", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#171717" };

/**
 * Runs before the first paint. The page is rendered dark (the default); this takes `dark` off again for people
 * who picked light, and always for customer pages (/go, /f, /p), which stay light for the people who open them.
 */
const themeScript = `try{var d=document.documentElement;var pub=/^\\/(go|f|p)(\\/|$)/.test(location.pathname);if(pub||localStorage.getItem("theme")==="light")d.classList.remove("dark")}catch(e){}`;

/** Shell only. The admin nav lives in (admin)/layout.tsx, so public pages (/go) don't get it. */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${anek.variable} ${anekHindi.variable} dark h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full bg-neutral-50 font-sans text-neutral-900">
        <TopLoader />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
