import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Logistics Intelligence",
  description: "Predictive shipment risk, disruption intelligence, and AI logistics decision support."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
