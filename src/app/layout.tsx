import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "GreenQuote", template: "%s · GreenQuote" },
  description: "Residential solar financing pre-qualification",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
