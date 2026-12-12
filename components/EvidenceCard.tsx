"use client";

import { BadgeCheck, ExternalLink } from "lucide-react";
import { useState } from "react";
import type { Source } from "../lib/evidence";
import { useLanguage } from "../app/language";

export type SourceKind = "website" | "docs" | "pricing" | "claim" | "community" | "owner";
const tone: Record<SourceKind, string> = {
  website: "official", docs: "official", pricing: "official", claim: "claim", community: "community", owner: "owner",
};

export function Favicon({ domain }: { domain: string }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  return <span className="favicon" aria-hidden="true">
    {state !== "ready" && domain.charAt(0)}
    {state !== "failed" && <img src={`https://${domain}/favicon.ico`} alt="" loading="lazy" referrerPolicy="no-referrer"
      style={state === "ready" ? undefined : { opacity: 0 }}
      onLoad={event => setState(event.currentTarget.naturalWidth > 1 ? "ready" : "failed")} onError={() => setState("failed")} />}
  </span>;
}

export function SourceCard({ source, quote, kind, foundBy, savedAt, cite }: {
  source: Source;
  quote?: string;
  kind?: SourceKind;
  foundBy?: "exa" | "user";
  savedAt?: number;
  cite?: number;
}) {
  const t = useLanguage();
  const offset = quote ? source.excerpt.indexOf(quote) : -1;
  const start = offset > 60 ? offset - 60 : 0;
  const end = Math.max(start + 320, offset >= 0 && quote ? offset + quote.length + 40 : 0);
  const shortened = start > 0 || source.excerpt.length > end;
  return (
    <article className="source" data-kind={kind && tone[kind]}>
      <div className="source-head">
        {source.url && <Favicon domain={source.domain} />}
        <b>{source.url ? source.domain : t.owner}</b>
        {kind && <span className="tag" data-kind={tone[kind]}>{t.authority[kind]}</span>}
        {foundBy && source.url && <span className="tag">{t.foundBy[foundBy]}</span>}
        {cite && <span className="cite-num" aria-label={`${t.cited} ${cite}`}>{cite}</span>}
      </div>
      {source.url ? <a className="source-title" href={source.url} target="_blank" rel="noreferrer">
        {source.title}<ExternalLink className="icon" aria-hidden="true" />
      </a> : <b className="source-title">{t.ownerNote}</b>}
      {(source.excerpt || source.image) && <div className="source-body">
        {source.excerpt && <blockquote className="source-quote" dir="auto">
          {start > 0 && "… "}
          {offset >= 0 && quote ? <>
            {source.excerpt.slice(start, offset)}<mark>{quote}</mark>{source.excerpt.slice(offset + quote.length, end)}
          </> : source.excerpt.slice(0, end)}
          {source.excerpt.length > end && " …"}
        </blockquote>}
        {source.image && <a href={source.image} target="_blank" rel="noreferrer" aria-label={`${t.image} · ${source.domain}`}>
          <img className="source-thumb" alt="" src={source.image} referrerPolicy="no-referrer"
            onError={event => { event.currentTarget.parentElement!.hidden = true; }} />
        </a>}
      </div>}
      {shortened && <details><summary>{t.readMore}</summary><blockquote className="source-quote" dir="auto">{source.excerpt}</blockquote></details>}
      {(offset >= 0 || savedAt || source.date) && <div className="source-foot">
        {offset >= 0 && <span className="tag" data-kind="verified"><BadgeCheck className="icon" aria-hidden="true" />{t.verified}</span>}
        {savedAt && <span>{t.saved} <time>{new Date(savedAt).toLocaleString(t.locale, {
          timeZone: "Asia/Bangkok", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
        })} ICT</time></span>}
        {source.date && <span>{t.published} <time>{source.date}</time></span>}
      </div>}
    </article>
  );
}
