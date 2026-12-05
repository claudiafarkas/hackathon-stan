import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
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
      <body className={`${inter.className} min-h-screen bg-paper text-ink antialiased`}>
        {children}
      </body>
    </html>
  );
}
