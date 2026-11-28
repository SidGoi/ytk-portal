import type { Metadata } from "next";
import { Fredoka, Noto_Sans_Gujarati } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-fredoka",
  display: "swap",
});

const notoGujarati = Noto_Sans_Gujarati({
  subsets: ["gujarati"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-gujarati",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Yuva Talim Kendra — Satra Management Portal",
  description:
    "Sevak Registration, Room Allocation, Seating Arrangement, Exams, and Group Management System",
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
      className={`${fredoka.variable} ${notoGujarati.variable}`}
    >
      <body
        className={`${fredoka.className} antialiased bg-slate-50 text-slate-900`}
      >
        {children}
        <Toaster
          theme="light"
          position="bottom-right"
          duration={2500}
          richColors
          toastOptions={{
            style: {
              fontFamily: "var(--font-fredoka), sans-serif",
            },
          }}
        />
      </body>
    </html>
  );
}
