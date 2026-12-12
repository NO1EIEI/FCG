import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Noto_Sans_Thai } from "next/font/google";
import { cookies } from "next/headers";
import { copy, languageCookie, parseLanguage } from "../lib/i18n";
import "./globals.css";

// Inter's optical-size axis renders large text in its Display cut.
const latin = Inter({ subsets: ["latin"], axes: ["opsz"], variable: "--font-latin", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });
const thai = Noto_Sans_Thai({ subsets: ["thai"], variable: "--font-thai", display: "swap" });

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e9e9e9" },
    { media: "(prefers-color-scheme: dark)", color: "#060606" },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  const t = copy[parseLanguage((await cookies()).get(languageCookie)?.value)];
  return { title: `FCG · ${t.title}`, description: t.description };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const lang = parseLanguage((await cookies()).get(languageCookie)?.value);
  return <html lang={lang} className={`${latin.variable} ${mono.variable} ${thai.variable}`}><body>{children}</body></html>;
}
