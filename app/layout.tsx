import "./globals.css";
import GlobalTheme from "@/components/GlobalTheme";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "PT.MITRA GARAM BOGATAMA",
  description: "PT. Mitra Garam Bogatama ERP",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-background text-foreground">
        <GlobalTheme>{children}</GlobalTheme>
      </body>
    </html>
  );
}