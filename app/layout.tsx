import type { Metadata } from "next";
import { Great_Vibes, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

const script = Great_Vibes({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-script",
  display: "swap",
});

export const preferredRegion = "pdx1";

export const metadata: Metadata = {
  title: "LinkUp",
  description: "A personal connection graph.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} ${script.variable} min-h-screen bg-paper text-ink antialiased`}>
        {children}
      </body>
    </html>
  );
}
