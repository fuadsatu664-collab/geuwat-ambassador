import type { Metadata } from "next";
import "./globals.css";
import "./styles/scrollbar.css";
import { PartnerAuthProvider } from "@/contexts/PartnerAuthContext";

export const metadata: Metadata = {
  title: "Geuwat Ambassador",
  description: "Geuwat Ambassador dashboard (mock, offline)",
  icons: {
    icon: '/icon.png',
    apple: '/apple-icon.png',
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <PartnerAuthProvider>
          {children}
        </PartnerAuthProvider>
      </body>
    </html>
  );
}
