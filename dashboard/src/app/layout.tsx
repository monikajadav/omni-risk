import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Omni-Risk Intelligence Platform",
  description: "Enterprise AI Supply Chain Risk Management",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-white antialiased min-h-screen selection:bg-blue-100 selection:text-blue-900`}>
        {children}
      </body>
    </html>
  );
}
