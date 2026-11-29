import type { Metadata } from "next";
import { Poppins, Noto_Sans_Gujarati } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-poppins",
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
      className={`${poppins.variable} ${notoGujarati.variable}`}
    >
      <body
        className={`${poppins.className} font-sans antialiased bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100`}
        style={{ fontFamily: "var(--font-poppins), var(--font-gujarati), sans-serif" }}
      >
        <ThemeProvider>
          {children}
          <Toaster
            position="bottom-right"
            duration={2500}
            richColors
            toastOptions={{
              style: {
                fontFamily: "var(--font-poppins), var(--font-gujarati), sans-serif",
              },
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
