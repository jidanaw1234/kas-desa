import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KasDesa — Transparan bersama",
  description: "Pengelolaan kas desa dan pembayaran warga yang transparan.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="id"><body>{children}</body></html>;
}
