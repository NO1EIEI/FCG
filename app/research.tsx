"use client";

import type { FunctionReturnType } from "convex/server";
import {
  ArrowRight, BadgeCheck, BookOpen, ExternalLink, FlaskConical, Globe, Info, MessagesSquare, OctagonX, RotateCcw, ShieldQuestion,
  Sparkles, Square, Tag,
} from "lucide-react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import { Favicon, SourceCard } from "../components/EvidenceCard";
import type { Source } from "../lib/evidence";
import { angleLabel } from "../lib/i18n";
import { notice } from "../lib/notices";
import { useLanguage } from "./language";

export type Report = NonNullable<FunctionReturnType<typeof api.runs.get>>;

export type EvidenceReport = Pick<Report, "language" | "rows" | "own" | "claimUrl" | "checkedAt" | "analysis">
  & Partial<Pick<Report, "candidates" | "focus">>;

export type FollowUp = { busy: boolean; simulate: () => Promise<boolean>; reanalyze: (urls: string[]) => Promise<void> };
type Unverified = Extract<NonNullable<Report["analysis"]>, { available: false }>;
type Reference = NonNullable<Unverified["references"]>[number];

const verdictTone = { supported: "ok", conflicting: "warn", uncertain: undefined } as const;
const evidenceCount = (row: EvidenceReport["rows"][number]) =>
  Number(!!row.site.excerpt) + Number(!!row.price) + row.docs.length + row.threads.length;

function Quotes({ references }: { references: Reference[] }) {
  const t = useLanguage();
  return <ol>{references.map((ref, i) => <li key={`${ref.id}-${i}`}>
    <span className="cite-num">{i + 1}</span>
    <div>
      <blockquote dir="auto"><mark>{ref.quote}</mark></blockquote>
      {ref.url ? <a href={ref.url} target="_blank" rel="noreferrer">
        <Favicon domain={ref.domain} />{ref.domain}<ExternalLink className="icon" aria-hidden="true" />
      </a> : <span>{t.owner}</span>}
    </div>
  </li>)}</ol>;
}

// Simulated what-ifs and missing evidence for a report without a verified conclusion. Never presented as findings.
function Hypothesis({ report, analysis, followUp }: { report: EvidenceReport; analysis: Unverified; followUp?: FollowUp }) {
  const t = useLanguage();
  const [links, setLinks] = useState("");
  const [failed, setFailed] = useState(false);
  const other = t.lang === "th" ? "en" : "th";
  const branchLang = analysis.hypothesis?.[t.lang].length ? t.lang : other;
  const branches = analysis.hypothesis?.[branchLang] ?? [];
  const missing = report.rows.flatMap(row => row.site.url ? [
    !row.site.excerpt && t.need.site(row.site.domain),
    !row.price && t.need.pricing(row.site.domain),
    !row.docs.some(doc => doc.url !== report.claimUrl) && t.need.docs(row.site.domain),
    !row.threads.length && t.need.community(row.site.domain),
  ] : []).filter((item): item is string => !!item);
  if (!missing.length && report.focus) missing.push(t.need.quotes(angleLabel(report.focus, t.lang)));
  return <section className="panel hypothesis" aria-labelledby="hypothesis-title">
    <div className="section-head">
      <h2 id="hypothesis-title">{t.hypothesis}</h2>
      <span className="chip" data-tone="hypothesis">{t.hypothesisLabel}</span>
    </div>
    <p className="note">{t.hypothesisNote}</p>
    <h3>{t.whatIf}</h3>
    {branches.length > 0 ? <ol className="what-if" lang={branchLang}>{branches.map(branch => <li key={branch.condition}>
      <b>{branch.condition}</b>
      <p><ArrowRight className="icon" aria-hidden="true" /><small>{t.then}</small><span>{branch.action}</span></p>
      <p><FlaskConical className="icon" aria-hidden="true" /><small>{t.lowCost}</small><span>{branch.test}</span></p>
    </li>)}</ol> : followUp && <button type="button" className="btn btn-secondary" disabled={followUp.busy}
      onClick={async () => setFailed(!await followUp.simulate())}>
      <Sparkles className="icon" aria-hidden="true" />{followUp.busy ? t.simulating : t.simulate}
    </button>}
    {failed && !branches.length && <p className="note" role="alert">{t.simulateFailed}</p>}
    <h3>{t.toCheck}</h3>
    <ul className="checklist">{missing.map(item => <li key={item}><Square className="icon" aria-hidden="true" />{item}</li>)}</ul>
    {followUp && <form className="links" onSubmit={e => {
      e.preventDefault();
      void followUp.reanalyze(links.split(/\s+/).filter(Boolean));
    }}>
      <label className="field">{t.links}
        <textarea className="input" rows={3} value={links} placeholder={t.linksHint} disabled={followUp.busy}
          onChange={e => setLinks(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-primary" disabled={followUp.busy}>
        <RotateCcw className="icon" aria-hidden="true" />{t.reanalyze}
      </button>
    </form>}
  </section>;
}

export function Results({ report, recorded, followUp }: { report: EvidenceReport; recorded?: boolean; followUp?: FollowUp }) {
  const t = useLanguage();
  const [selected, setSelected] = useState("");
  const [recurring, setRecurring] = useState(false);
  if (!report.rows.length) return null;
  const original = report.language ?? "th";
  const counts = report.rows.map(evidenceCount);
  const index = selected ? Math.max(0, report.rows.findIndex(row => row.site.domain === selected)) : Math.max(0, counts.findIndex(n => n > 0));
  const { site, price, docs, threads, priceFailed, communityFailed } = report.rows[index];
  const claim = report.rows.flatMap(row => row.docs).find(doc => doc.url === report.claimUrl);
  const data = report.analysis?.available ? report.analysis : undefined;
  const unverified = report.analysis?.available === false ? report.analysis : undefined;
  const translation = original !== t.lang && data?.translation?.language === t.lang ? data.translation : undefined;
  const lang = translation ? t.lang : original;
  const references = data?.references ?? unverified?.references ?? [];
  const found = report.rows.map((row, i) => ({ name: row.site.url ? row.site.domain : t.owner, n: counts[i] }))
    .sort((a, b) => b.n - a.n).map(({ name, n }) => t.itemsFrom(n, name)).join(t.and);
  const quoteFor = (source: Source) => references.find(ref => ref.url === source.url && source.excerpt.includes(ref.quote))?.quote;
  const cite = (source: Source) => {
    const at = references.findIndex(ref => ref.url === source.url && source.excerpt.includes(ref.quote));
    return at < 0 ? undefined : at + 1;
  };
  const isOwn = (domain: string) => domain === report.own?.domain;
  const siteFoundBy = (domain: string) => !isOwn(domain) && report.candidates?.some(c => c.domain === domain) ? "exa" : "user";
  const checked = report.checkedAt ? `${new Date(report.checkedAt).toLocaleString(t.locale, {
    timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  })} ICT` : "";
  const limits = [
    t.caveat,
    report.rows.some(row => row.priceFailed || row.communityFailed) && t.partialLimit,
    report.claimUrl && !claim && t.noClaim,
    report.rows.some(row => !row.site.url) && t.ownerLimit,
    t.noMetrics,
  ].filter((item): item is string => !!item);
  const detail = (source: Source, kind: "docs" | "pricing" | "community", at = 0) =>
    <SourceCard key={`${source.url}-${at}`} source={source} quote={quoteFor(source)} cite={cite(source)} kind={kind} foundBy="exa" savedAt={report.checkedAt} />;

  return (
    <div className="report">
      {recorded && <p className="recorded"><span className="chip">{t.replay}</span>{checked && <span>{t.checkedAt} <time>{checked}</time></span>}</p>}

      <section className="panel summary" data-status={data?.status} aria-labelledby="summary-title">
        <div className="summary-main">
          <div className="section-head">
            <h2 id="summary-title">{t.summary}</h2>
            {data && <span className="chip" data-tone={verdictTone[data.status]}>{t.verdict[data.status]}</span>}
            {unverified && <span className="chip" data-tone="warn">{t.partial}</span>}
          </div>
          {data ? <p className="finding" lang={lang}>{(translation ?? data).finding}</p>
            : unverified ? <>
              <p className="finding partial-finding">{t.partialFound(found)}</p>
              <p className="note">{notice(unverified.reason, t.lang)}</p>
            </>
            : <p className="note">{t.stages.analysis}</p>}
          {data && original !== t.lang && <p className="translation-note">{translation ? t.translated : t.original}</p>}
          {checked && <p className="model-line">{t.checkedAt} <time>{checked}</time></p>}
        </div>
        <aside className="limits" aria-labelledby="limits-title">
          <h3 id="limits-title"><Info className="icon" aria-hidden="true" />{t.limits}</h3>
          <ul>{limits.map(item => <li key={item}>{item}</li>)}</ul>
        </aside>
      </section>

      {data && <section className="panel decision" aria-labelledby="decision-title">
        <div className="section-head">
          <h2 id="decision-title">{t.decision}</h2>
          <div className="segmented" role="group" aria-label={t.decision}>
            <button type="button" aria-pressed={!recurring} onClick={() => setRecurring(false)}>{t.oneTime}</button>
            <button type="button" aria-pressed={recurring} onClick={() => setRecurring(true)}>{t.recurring}</button>
          </div>
        </div>
        <p className="recommendation" role="status" lang={lang}>{recurring ? (translation ?? data).recurring : (translation ?? data).oneTime}</p>
        <dl className="reasons">
          <div><dt><ShieldQuestion className="icon" aria-hidden="true" />{t.objection}</dt><dd lang={lang}>{(translation ?? data).objection}</dd></div>
          <div><dt><FlaskConical className="icon" aria-hidden="true" />{t.nextTest}</dt><dd lang={lang}>{(translation ?? data).nextTest}</dd></div>
          <div><dt><OctagonX className="icon" aria-hidden="true" />{t.stopIf}</dt><dd lang={lang}>{(translation ?? data).stopIf}</dd></div>
        </dl>
      </section>}

      {unverified && <Hypothesis report={report} analysis={unverified} followUp={followUp} />}

      {references.length > 0 && <section className="panel cited" aria-labelledby="cited-title">
        <div className="section-head">
          <h2 id="cited-title">{data ? t.cited : t.oneSide}</h2>
          <span className="tag" data-kind="verified"><BadgeCheck className="icon" aria-hidden="true" />{t.verified}</span>
        </div>
        <Quotes references={references} />
        <p className="model-line">{t.caveat}</p>
      </section>}

      {report.claimUrl && report.own && <section className="claim-section" aria-labelledby="claim-title">
        <div className="section-head"><h2 id="claim-title">{t.match}</h2></div>
        <div className="claim-check">
          <div>
            <h3>{t.theirClaim}</h3>
            {claim ? <SourceCard source={claim} quote={quoteFor(claim)} cite={cite(claim)} kind="claim" foundBy="user" savedAt={report.checkedAt} />
              : <p className="empty">{t.noClaim}</p>}
          </div>
          <div>
            <h3>{t.yourSide}</h3>
            <SourceCard source={report.own} quote={quoteFor(report.own)} cite={cite(report.own)}
              kind={report.own.url ? "website" : "owner"} foundBy="user" savedAt={report.checkedAt} />
          </div>
        </div>
      </section>}

      <section aria-labelledby="glance-title">
        <div className="section-head"><h2 id="glance-title">{t.glance}</h2></div>
        <div className="table-wrap">
          <table className="glance">
            <thead><tr>
              <td />
              {report.rows.map(row => <th scope="col" key={row.site.domain}>
                {row.site.url ? row.site.domain : t.owner}<small>{isOwn(row.site.domain) ? t.yours : t.competitor}</small>
              </th>)}
            </tr></thead>
            <tbody>
              <tr><th scope="row">{t.rows.website}</th>{report.rows.map(row => <td key={row.site.domain}>
                {row.site.url ? <a href={row.site.url} target="_blank" rel="noreferrer">{row.site.title}</a> : t.ownerNote}
              </td>)}</tr>
              <tr><th scope="row">{t.rows.price}</th>{report.rows.map(row => <td key={row.site.domain}>
                {row.priceFailed ? t.priceFailed : row.price?.amount
                  ? <a href={row.price.url} target="_blank" rel="noreferrer">{row.price.amount}</a> : t.noPrice}
              </td>)}</tr>
              <tr><th scope="row">{t.rows.docs}</th>{report.rows.map(row => <td key={row.site.domain}>
                {t.pages(row.docs.filter(doc => doc.url !== report.claimUrl).length)}
              </td>)}</tr>
              <tr><th scope="row">{t.rows.community}</th>{report.rows.map(row => <td key={row.site.domain}>
                {row.communityFailed ? t.threadFailed : t.threads(row.threads.length)}
              </td>)}</tr>
            </tbody>
          </table>
        </div>
        <p className="note table-note">{t.priceCaveat}</p>
      </section>

      <section aria-labelledby="evidence-title">
        <div className="section-head">
          <h2 id="evidence-title">{t.evidence}</h2>
          {checked && <span className="note">{t.checkedAt} <time>{checked}</time></span>}
        </div>
        <div className="sides">{report.rows.map(row => (
          <button type="button" key={row.site.domain} aria-pressed={row.site.domain === site.domain} onClick={() => setSelected(row.site.domain)}>
            <small>{isOwn(row.site.domain) ? t.yours : t.competitor}</small>
            <b>{row.site.url ? row.site.domain : t.owner}</b>
          </button>
        ))}</div>
        <h3 className="side-title">{t.about} {site.url ? site.domain : t.yours}</h3>
        <div className="side-detail">
          <section>
            <h4><Globe className="icon" aria-hidden="true" />{site.url ? t.fromSite : t.fromOwner}</h4>
            <SourceCard source={site} quote={quoteFor(site)} cite={cite(site)} kind={site.url ? "website" : "owner"}
              foundBy={siteFoundBy(site.domain)} savedAt={report.checkedAt} />
            {docs.some(doc => doc.url !== report.claimUrl) && <>
              <h4><BookOpen className="icon" aria-hidden="true" />{t.docs}</h4>
              {docs.filter(doc => doc.url !== report.claimUrl).map((doc, at) => detail(doc, "docs", at))}
            </>}
            <h4><Tag className="icon" aria-hidden="true" />{t.pricing}</h4>
            {price ? detail(price, "pricing") : <p className="empty">{priceFailed ? t.priceFailed : t.noPricePage}</p>}
          </section>
          <section>
            <h4><MessagesSquare className="icon" aria-hidden="true" />{t.discussion}</h4>
            <p className="note">{t.feedbackHint}</p>
            {threads.map((thread, at) => detail(thread, "community", at))}
            {!threads.length && <p className="empty">{communityFailed ? t.threadFailed : t.noThreads}</p>}
          </section>
        </div>
      </section>
    </div>
  );
}
