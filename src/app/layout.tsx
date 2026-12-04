import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Google_Sans } from "next/font/google";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import "./globals.css";

const googleSans = Google_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-google-sans",
  display: "swap",
  adjustFontFallback: false,
});

const anekGujarati = localFont({
  src: "./fonts/anek-gujarati-gujarati.woff2",
  weight: "100 800",
  style: "normal",
  variable: "--font-anek-gujarati",
  display: "swap",
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value: "U+0964-0965, U+0A80-0AFF",
    },
  ],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#2563eb",
};

export const metadata: Metadata = {
  title: "Yuva Talim Kendra — Satra Management Portal",
  description:
    "Sevak Registration, Room Allocation, Seating Arrangement, Exams, and Group Management System",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "YTK Portal",
  },
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
};



export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode; 
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${googleSans.variable} ${anekGujarati.variable}`}
    >
      <body
        className="font-sans antialiased bg-slate-50 text-slate-900 dark:bg-black dark:text-neutral-100"
      >
        <Script id="ytk-accent-vars-init" strategy="beforeInteractive">
          {`(function(){try{var raw=localStorage.getItem("ytk_accent_vars_cache");if(!raw)return;var vars=JSON.parse(raw);var root=document.documentElement;for(var k in vars){if(Object.prototype.hasOwnProperty.call(vars,k))root.style.setProperty(k,vars[k]);}}catch(e){}})();`}
        </Script>
        <ThemeProvider>
          {children}
          <Toaster
            position="bottom-right"
            duration={2500}
            richColors
            toastOptions={{
              style: {
                fontFamily:
                  "var(--font-anek-gujarati), var(--font-google-sans), sans-serif",
              },
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
