import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FretFlow",
  description: "AI guitar visualization videos from MIDI, Guitar Pro, MusicXML, and audio recordings."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
