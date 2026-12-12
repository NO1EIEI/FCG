"use client";

import { ExternalLink } from "lucide-react";
import { createContext, useContext, useState } from "react";
import { copy, languageCookie, type Language } from "../lib/i18n";
import { BrandMark } from "../components/BrandMark";

const LanguageContext = createContext(copy.th);
const ChooseContext = createContext<(next: Language) => void>(() => {});
export const useLanguage = () => useContext(LanguageContext);

export function LanguageShell({ initial, children }: { initial: Language; children: React.ReactNode }) {
  const [lang, setLang] = useState(initial);
  function choose(next: Language) {
    document.cookie = `${languageCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = next;
    document.title = `FCG · ${copy[next].title}`;
    document.querySelector('meta[name="description"]')?.setAttribute("content", copy[next].description);
    setLang(next);
  }
  return <ChooseContext.Provider value={choose}>
    <LanguageContext.Provider value={copy[lang]}>{children}</LanguageContext.Provider>
  </ChooseContext.Provider>;
}

export function LanguageToggle() {
  const t = useLanguage();
  const choose = useContext(ChooseContext);
  return <div className="languages" role="group" aria-label={t.language}>
    {(["th", "en"] as const).map(code => (
      <button type="button" key={code} lang={code} aria-label={code === "th" ? "ภาษาไทย" : "English"}
        aria-pressed={t.lang === code} onClick={() => choose(code)}>{code.toUpperCase()}</button>
    ))}
  </div>;
}

export function Setup({ connected, settings }: { connected: boolean; settings: string }) {
  const t = useLanguage();
  return <main className="setup-page">
    <section className="panel setup">
      <div className="setup-top"><span className="brand"><BrandMark /><span><b>FCG</b><small>{t.tagline}</small></span></span><LanguageToggle /></div>
      <h1>{t.setup}</h1>
      <p className="note">{t.setupHint}</p>
      <dl>
        <div>
          <dt>Convex Dev</dt>
          <dd><span className="chip" data-tone={connected ? "ok" : "bad"}>{connected ? t.connected : t.offline}</span></dd>
        </div>
        <div>
          <dt>Exa API</dt>
          <dd><span className="chip" data-tone="warn">{connected ? t.missingKey : t.unknownKey}</span></dd>
        </div>
      </dl>
      {connected && <p>{t.add} <code>EXA_API_KEY</code> {t.addHint}</p>}
      <nav>
        <a className="btn btn-primary" href={settings} target="_blank" rel="noreferrer">
          {t.openSettings}<ExternalLink className="icon" aria-hidden="true" />
        </a>
        <a className="btn btn-secondary" href="/">{t.checkAgain}</a>
        <a href="/demo">{t.recorded}</a>
      </nav>
    </section>
  </main>;
}
