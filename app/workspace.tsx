"use client";

import { ConvexProvider, ConvexReactClient, useAction, useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import {
  ArrowRight, Bookmark, CircleCheck, CircleDot, ExternalLink, FileText, Flag, Link2, PenLine, Plus, RotateCcw, Scale, Search,
  ShieldCheck, TriangleAlert, Undo2,
} from "lucide-react";
import { Fragment, useEffect, useState, type CSSProperties } from "react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Favicon, SourceCard } from "../components/EvidenceCard";
import type { Source } from "../lib/evidence";
import { angleLabel, type copy } from "../lib/i18n";
import { notice } from "../lib/notices";
import { useLanguage } from "./language";
import { Results, type Report } from "./research";
import { AppShell, Brand, SidebarFoot } from "./shell";

const fields = ["value", "customers", "revenue", "channels", "costs", "activities", "partners"] as const;
type Field = typeof fields[number];
type Text = typeof copy.th;
type History = FunctionReturnType<typeof api.runs.history>;
type Perform = (task: () => Promise<unknown>) => Promise<void>;
type Access = { id: Id<"runs">; owner: string; language: Text["lang"] };
const stepIndex = { profiling: 1, review: 1, discovery: 2, choose: 2, research: 3, analysis: 3, done: 3, partial: 3 };
const running = new Set<Report["stage"]>(["profiling", "discovery", "research", "analysis"]);
const toneAttr = { run: "run", input: "warn", ok: "ok", warn: "warn" } as const;
const example = "https://tally.so/help/payment-forms";
const accessKey = "fcg:session";
const currentKey = "fcg:current";
const zone = "Asia/Bangkok";

const status = (stage: Report["stage"]) =>
  running.has(stage) ? "run" : stage === "review" || stage === "choose" ? "input" : stage === "done" ? "ok" : "warn";
const day = (at: number) => new Date(at).toLocaleDateString("en-CA", { timeZone: zone });
const when = (at: number, t: Text) => new Date(at).toLocaleString(t.locale, day(at) === day(Date.now())
  ? { timeZone: zone, hour: "2-digit", minute: "2-digit" } : { timeZone: zone, day: "numeric", month: "short" });
const subtitle = (item: History[number], t: Text) =>
  [item.rival ? t.versus(item.rival) : t.stages[item.stage], item.superseded && t.old].filter(Boolean).join(" · ");
const hostname = (raw?: string) => {
  try { return raw ? new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.replace(/^www\./, "") : undefined; }
  catch { return undefined; }
};

function eventIcon(text: string) {
  if (/ไม่สำเร็จ|ไม่ได้|ไม่พบ|ไม่พอ|ไม่อนุญาต|ขีดจำกัด|เกินกำหนด|ไม่พร้อม|ไม่ครบ|ยังไม่/.test(text)) return TriangleAlert;
  if (/^(เริ่ม)?อ่าน/.test(text)) return FileText;
  if (/ค้น|คัด/.test(text)) return Search;
  if (/^พบ/.test(text)) return Flag;
  if (/ตรวจ|วิเคราะห์|ข้อโต้แย้ง|AI/.test(text)) return Scale;
  if (/ยืนยัน|เลือก|บันทึก|รับข้อมูล/.test(text)) return CircleCheck;
  return CircleDot;
}

function StatusChip({ stage }: { stage: Report["stage"] }) {
  const t = useLanguage();
  const tone = status(stage);
  return <span className="chip" data-tone={toneAttr[tone]}>{t.tone[tone]}</span>;
}

function Feed({ events }: { events: Report["events"] }) {
  const t = useLanguage();
  return <ol>{events.map((event, i) => {
    const Icon = eventIcon(event.text);
    return <li key={i}>
      <Icon className="icon" aria-hidden="true" />
      <time>{new Date(event.at).toLocaleTimeString(t.locale, { timeZone: zone, hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time>
      <span>{notice(event.text, t.lang)}</span>
    </li>;
  })}</ol>;
}

function Live({ run }: { run: Report }) {
  const t = useLanguage();
  const sources = [run.own, ...run.rows.flatMap(row => [row.site, ...row.docs, row.price, ...row.threads])]
    .filter((source): source is Source => !!source?.url)
    .filter((source, i, all) => all.findIndex(other => other.url === source.url) === i)
    .reverse().slice(0, 6);
  return <div className="live">
    <section className="panel feed" aria-labelledby="live-title">
      <div className="section-head"><h2 id="live-title">{t.live}</h2><span className="note">ICT</span></div>
      <p role="status" aria-atomic="true">{notice(run.events.at(-1)?.text ?? t.stages[run.stage], t.lang)}</p>
      <Feed events={run.events} />
    </section>
    <section className="panel latest" aria-labelledby="latest-title">
      <div className="section-head"><h2 id="latest-title">{t.latest}</h2><span className="note">{t.sources(sources.length)}</span></div>
      {sources.length ? <ul>{sources.map(source => <li key={source.url} className="source-line">
        <Favicon domain={source.domain} />
        <div><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a><small>{source.domain}</small></div>
      </li>)}</ul> : <p className="empty">{t.waiting}</p>}
    </section>
  </div>;
}

function Review({ run, ai, busy, perform, setError, access }: {
  run: Report & { profile: NonNullable<Report["profile"]> }; ai: boolean; busy: boolean; perform: Perform; setError: (error: string) => void; access: Access;
}) {
  const t = useLanguage();
  const confirm = useMutation(api.runs.confirm);
  const classify = useAction(api.research.classifyCorrection);
  const [profile, setProfile] = useState(run.profile);
  const [replies, setReplies] = useState<Partial<Record<Field, string>>>({});
  const [focus, setFocus] = useState(run.focus);
  const [manual, setManual] = useState(!!run.rival);
  const [rival, setRival] = useState(run.rival ?? "");
  const [claimUrl, setClaimUrl] = useState(run.claimUrl ?? "");
  const [note, setNote] = useState("");
  const [previous, setPrevious] = useState<typeof profile>();
  const fromAi = !!run.questions?.length;
  const questions = run.questions?.length
    ? run.questions.map(q => ({ field: q.field, ...(q[t.lang] ?? { question: q.question, options: q.options }) }))
    : (["customers", "revenue", "channels"] as const).filter(field => !run.profile[field]?.trim())
      .map(field => ({ field, question: t.presets[field].question, options: t.presets[field].options.map(([label, detail]) => ({ label, detail })) }));
  const unknown = fields.filter(field => !profile[field]?.trim()).length;
  const set = (field: Field, value: string) => setProfile(current => ({ ...current, [field]: value }));
  function origin(field: Field) {
    const value = profile[field]?.trim();
    if (!value) return "";
    if (value !== run.profile[field]?.trim()) return t.you;
    if (!run.website || (run.revision ?? 1) > 1) return t.owner;
    return run.own?.excerpt.includes(value) ? run.own.domain : t.aiSummary;
  }

  return <form className="review" onSubmit={e => {
    e.preventDefault();
    void perform(() => confirm({ ...access, profile, focus, rival: manual ? rival : "", claimUrl: manual ? claimUrl : "" }));
  }}>
    <div className="review-main">
      {questions.length > 0 && <>
        <div className="review-intro"><h2>{t.askTitle}</h2><p className="note">{t.askHint}</p></div>
        {questions.map(q => <fieldset className="ask" key={q.field} disabled={busy}>
          <legend lang={textLang(q.question)}>{q.question}</legend>
          <p className="ask-meta">
            <span>{fromAi ? t.aiOptions : t.starterOptions}</span><span>{t.fills(t.fields[q.field])}</span>
            {textLang(q.question) !== t.lang && <span>{t.questionOriginal}</span>}
          </p>
          <div className="options" lang={textLang(q.question)}>{q.options.map(option => {
            const checked = profile[q.field] === option.label;
            return <label className="option" data-checked={checked} key={option.label}>
              <input type="radio" className="sr-only" name={`ask-${q.field}`} checked={checked}
                onChange={() => { set(q.field, option.label); setReplies(current => ({ ...current, [q.field]: "" })); }} />
              <b>{option.label}</b><span>{option.detail}</span>
            </label>;
          })}</div>
          <label className="reply">{t.reply}
            <input value={replies[q.field] ?? ""} maxLength={300} placeholder={t.replyHint} onChange={e => {
              setReplies(current => ({ ...current, [q.field]: e.target.value }));
              set(q.field, e.target.value);
            }} />
          </label>
        </fieldset>)}
      </>}
      <section className="panel plan" aria-labelledby="plan-title">
        <div className="review-intro"><h2 id="plan-title">{t.plan}</h2><p className="note">{t.canEdit}</p></div>
        <label className="field">{t.focus}
          <input className="input" required maxLength={150} placeholder={t.focusHint} value={focus} disabled={busy} onChange={e => setFocus(e.target.value)} />
        </label>
        <div className="angles">{t.angles.map(angle => <button key={angle} type="button" disabled={busy}
          aria-pressed={focus === angle} onClick={() => setFocus(angle)}>{angle}</button>)}</div>
        <div className="segmented" role="group" aria-label={t.competitor}>
          <button type="button" aria-pressed={!manual} disabled={busy} onClick={() => { setManual(false); setRival(""); setClaimUrl(""); }}>{t.auto}</button>
          <button type="button" aria-pressed={manual} disabled={busy} onClick={() => setManual(true)}>{t.specify}</button>
        </div>
        {manual && <label className="field">{t.competitorUrl}
          <input className="input" inputMode="url" required maxLength={1500} placeholder={t.rivalHint} value={rival} disabled={busy}
            onChange={e => setRival(e.target.value)} />
        </label>}
        {manual && rival.trim() && <label className="field">{t.claim}
          <input className="input" inputMode="url" maxLength={1500} placeholder={t.claimHint} value={claimUrl} disabled={busy}
            onChange={e => setClaimUrl(e.target.value)} />
        </label>}
        <div className="confirm-row">
          {run.input === example ? <button type="button" className="link-btn" disabled={busy} onClick={() => {
            setManual(true);
            setFocus("Stripe fees commission recurring subscription payments");
            setRival("https://www.fillout.com/help/payment-page");
            setClaimUrl("https://www.fillout.com/vs/tally");
          }}>{t.fillout}</button> : <span />}
          <button className="btn btn-primary" disabled={busy}>
            {busy ? t.saving : manual ? t.confirmPair : t.confirmSearch}<ArrowRight className="icon" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
    <aside className="panel snapshot" aria-labelledby="snapshot-title">
      <div className="section-head">
        <h2 id="snapshot-title">{t.snapshot}</h2>
        <span className="chip" data-tone={unknown ? "warn" : "ok"}>{unknown ? t.unknownCount(unknown) : `${fields.length}/${fields.length}`}</span>
      </div>
      {fields.map(field => <div className="snapshot-row" data-empty={!profile[field]?.trim()} key={field}>
        <div className="snapshot-label"><label htmlFor={`profile-${field}`}>{t.fields[field]}</label><small>{origin(field)}</small></div>
        <textarea id={`profile-${field}`} rows={1} maxLength={1500} required={field === "value"} disabled={busy}
          value={profile[field]} placeholder={t.unknown} onChange={e => set(field, e.target.value)} />
      </div>)}
      {ai && <div className="correction">
        <label htmlFor="correction" className="note">{t.correction}</label>
        <div>
          <input id="correction" className="input" value={note} disabled={busy} maxLength={300} onChange={e => setNote(e.target.value)} />
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !note.trim()} onClick={() => void perform(async () => {
            const field = await classify({ id: run._id, owner: access.owner, note });
            if (!field) { setError(t.confirmHint); return; }
            setPrevious(profile);
            set(field, note.trim());
            setNote("");
          })}>{t.preview}</button>
          {previous && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setProfile(previous); setPrevious(undefined); }}>
            <Undo2 className="icon" aria-hidden="true" />{t.undo}
          </button>}
        </div>
      </div>}
    </aside>
  </form>;
}

const textLang = (text: string) => /[\u0E00-\u0E7F]/.test(text) ? "th" : "en";

// Search highlights often arrive as markdown tables and link lists; keep only whole sentences.
function readable(excerpt: string) {
  const lines = excerpt.split("\n");
  const prose = lines.filter(line => (line.match(/\|/g) ?? []).length < 2);
  const text = (prose.length ? prose : lines).join(" ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ").replace(/[|#*_`>~]+|-{3,}/g, " ").replace(/\s+/g, " ").trim();
  const sentences = text.split(/(?<=[.!?])\s+/).filter(s => s.length >= 30 && s.length <= 240);
  return sentences.slice(0, 2).join(" ") || text.slice(0, 220);
}

function Candidate({ candidate, busy, select, chosen }: {
  candidate: Report["candidates"][number]; busy?: boolean; select?: () => void; chosen?: boolean;
}) {
  const t = useLanguage();
  const [broken, setBroken] = useState(false);
  const brief = candidate.brief;
  const summary = brief?.[t.lang];
  const excerpt = summary ? "" : readable(candidate.excerpt);
  const id = `candidate-${candidate.domain}`;
  return <article className="panel candidate" aria-labelledby={id} data-chosen={chosen || undefined}>
    <div className="candidate-image">
      {candidate.image && !broken ? <img src={candidate.image} alt="" loading="lazy" referrerPolicy="no-referrer"
        onError={() => setBroken(true)} /> : <Favicon domain={candidate.domain} />}
    </div>
    <header className="candidate-head">
      <Favicon domain={candidate.domain} />
      <h3 id={id}>{candidate.domain}</h3>
      <p><span className="tag">{t.foundBy.exa}</span>
        {candidate.secure && <span className="tag" data-kind="verified"><ShieldCheck className="icon" aria-hidden="true" />{t.secure}</span>}
        <a href={candidate.url} target="_blank" rel="noreferrer" title={candidate.title}>
          {t.open}<ExternalLink className="icon" aria-hidden="true" />
        </a>
      </p>
    </header>
    <div className="candidate-summary">
      {summary ? <p>{summary}</p> : excerpt ? <p lang={textLang(excerpt)}><q>{excerpt}</q></p> : <p className="missing">{t.notStated}</p>}
      <small>{summary ? t.exaSummary : t.pageExcerpt}</small>
    </div>
    <dl className="candidate-facts">{(["what", "audience", "pricing"] as const).map(key => <div key={key}>
      <dt>{t.brief[key]}</dt>
      <dd>{brief?.[key] ? <q lang={textLang(brief[key])}>{brief[key]}</q> : <span className="missing">{t.notStated}</span>}</dd>
    </div>)}</dl>
    <p className="candidate-matches">{candidate.matches.length > 0 && <>
      {t.matches}{candidate.matches.map(term => <span className="tag" key={term}>{term}</span>)}
    </>}</p>
    {select ? <button type="button" className="btn btn-secondary" disabled={busy} onClick={select}>{t.select} {candidate.domain}</button>
      : <p className="candidate-chosen">{chosen && <><CircleCheck className="icon" aria-hidden="true" />{t.chosen}</>}</p>}
  </article>;
}

function Candidates({ list, children }: { list: Report["candidates"]; children: (candidate: Report["candidates"][number]) => React.ReactNode }) {
  const count = Math.min(list.length, 3);
  return <div className="candidates" data-count={count} style={{ "--count": count } as CSSProperties}>{list.map(children)}</div>;
}

// Read-only view of a finished step, opened from the step bar.
function LookBack({ run, step, focus }: { run: Report; step: number; focus: string }) {
  const t = useLanguage();
  const rival = hostname(run.rival);
  if (step === 0) return run.own ? <SourceCard source={run.own} kind={run.own.url ? "website" : "owner"} foundBy="user" /> : null;
  if (step === 1) return <>
    {run.questions?.map(q => {
      const asked = q[t.lang] ?? { question: q.question, options: q.options };
      const answer = run.profile?.[q.field] ?? "";
      return <div className="panel past-question" key={q.field}>
        <h3 lang={textLang(asked.question)}>{asked.question}</h3>
        <ul>{asked.options.map(option => <li key={option.label} data-picked={answer.includes(option.label) || undefined}
          lang={textLang(option.label)}>{option.label}</li>)}</ul>
      </div>;
    })}
    {run.profile && <dl className="panel past-profile">
      {focus && <div><dt>{t.focus}</dt><dd lang={textLang(focus)}>{focus}</dd></div>}
      {fields.map(field => <div key={field}><dt>{t.fields[field]}</dt><dd>{run.profile?.[field] || t.unknown}</dd></div>)}
    </dl>}
  </>;
  return run.candidates.length ? <>
    <Candidates list={run.candidates}>{candidate => <Candidate key={candidate.domain} candidate={candidate}
      chosen={candidate.domain === rival} />}</Candidates>
    <p className="note">{t.quoted}</p>
  </> : <p className="note">{t.competitor} · {rival}</p>;
}

function Choose({ run, busy, perform, access }: { run: Report; busy: boolean; perform: Perform; access: Access }) {
  const t = useLanguage();
  const choose = useMutation(api.runs.choose);
  const [rival, setRival] = useState("");
  return <section className="choose" aria-labelledby="choose-title">
    <div className="section-head"><h2 id="choose-title">{t.choose}</h2><span className="note">{t.suggested}</span></div>
    {run.candidates.length ? <>
      <Candidates list={run.candidates}>{candidate => <Candidate key={candidate.domain} candidate={candidate} busy={busy}
        select={() => void perform(() => choose({ ...access, rival: candidate.url }))} />}</Candidates>
      <p className="note">{t.quoted}</p>
    </> : <p className="empty">{notice(run.events.at(-1)?.text ?? "", t.lang)}</p>}
    <form className="panel manual" onSubmit={e => { e.preventDefault(); void perform(() => choose({ ...access, rival })); }}>
      <label className="field">{t.manual}
        <input className="input" required maxLength={1500} placeholder={t.competitorUrl} value={rival} disabled={busy} onChange={e => setRival(e.target.value)} />
      </label>
      <button className="btn btn-secondary" disabled={busy}>{t.compare}</button>
    </form>
  </section>;
}

export function Run({ run, owner, open, ai }: { run: Report; owner: string; open?: (id: Id<"runs">) => void; ai: boolean }) {
  const t = useLanguage();
  const retry = useMutation(api.runs.retryAnalysis);
  const revise = useMutation(api.runs.revise);
  const addEvidence = useMutation(api.runs.addEvidence);
  const simulate = useAction(api.research.simulateHypothesis);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<number | null>(null);
  const access = { id: run._id, owner, language: t.lang };
  const final = run.stage === "done" || run.stage === "partial";
  const step = stepIndex[run.stage];
  const rival = run.rows[1]?.site.domain || hostname(run.rival);
  const title = run.website ? run.own?.domain ?? run.input : run.input.slice(0, 80);
  const focus = angleLabel(run.focus, t.lang);
  const looking = view !== null && view < step ? view : null;
  const followUp = !run.supersededBy && run.analysis?.available === false && run.rows.length === 2 && run.stage === "partial" ? {
    busy,
    simulate: async () => {
      let done = false;
      await perform(async () => { done = await simulate({ id: run._id, owner }); });
      return done;
    },
    reanalyze: (urls: string[]) => perform(() => urls.length ? addEvidence({ ...access, urls }) : retry(access)),
  } : undefined;

  async function perform(task: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(e instanceof ConvexError ? String(e.data) : "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setBusy(false);
    }
  }

  return <article className="run">
    <header className="run-head">
      <h1>{title}{rival && <span className="versus"> × {rival}</span>}</h1>
      <StatusChip stage={run.stage} />
      {final && <div className="run-actions">
        {!run.supersededBy && !run.analysis?.available && run.rows.length === 2 && run.attempt < 5 &&
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void perform(() => retry(access))}>
            <RotateCcw className="icon" aria-hidden="true" />{t.retry}
          </button>}
        {run.profile && <button type="button" className="btn btn-secondary btn-sm" disabled={busy}
          onClick={() => void perform(async () => open?.(run.supersededBy ?? await revise(access)))}>
          <PenLine className="icon" aria-hidden="true" />{run.supersededBy ? t.stale : t.revise}
        </button>}
      </div>}
    </header>
    <p className="run-meta">
      {t.stages[run.stage]}{(run.revision ?? 1) > 1 && ` · ${t.revision(run.revision ?? 1)}`}
      {focus && <> · <span lang={textLang(focus)}>{focus}</span></>}
    </p>
    <ol className="stepper" aria-label={t.progress}>{t.steps.map((label, i) => <li key={label}
      data-state={i < step || (final && i === step) ? "done" : i === step ? "current" : undefined}
      aria-current={i === step && !final ? "step" : undefined}>
      {i < step ? <button type="button" aria-pressed={looking === i} onClick={() => setView(looking === i ? null : i)}>{label}</button> : label}
    </li>)}</ol>
    {error && <p role="alert" className="run-error">{notice(error, t.lang)}</p>}
    {looking !== null ? <section className="look-back" aria-labelledby="look-back-title">
      <div className="section-head">
        <h2 id="look-back-title">{t.lookBack(t.steps[looking])}</h2>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setView(null)}>
          <Undo2 className="icon" aria-hidden="true" />{t.backTo}
        </button>
      </div>
      <LookBack run={run} step={looking} focus={focus} />
    </section> : <>
    {running.has(run.stage) && <Live run={run} />}
    {run.own && run.stage === "review" && <details className="panel initial" open={!run.own.excerpt}>
      <summary>{t.initial} · {run.website ? run.own.title : t.owner}</summary>
      {!run.own.excerpt && <p role="alert">{notice("อ่านเว็บไม่ได้ กรุณาเติมข้อมูลเอง", t.lang)}</p>}
      <SourceCard source={run.own} kind={run.own.url ? "website" : "owner"} foundBy="user" />
    </details>}
    {run.stage === "review" && run.profile && <Review run={{ ...run, profile: run.profile }} ai={ai} busy={busy}
      perform={perform} setError={setError} access={access} />}
    {run.stage === "choose" && <Choose run={run} busy={busy} perform={perform} access={access} />}
    {final && <Results report={run} followUp={followUp} />}
    {run.stage !== "review" && run.profile && focus && <details className="panel initial confirmed">
      <summary>{t.confirmed} · <span lang={textLang(focus)}>{focus}</span></summary>
      <dl>{fields.map(field => <div key={field}><dt>{t.fields[field]}</dt><dd>{run.profile?.[field] || t.unknown}</dd></div>)}</dl>
    </details>}
    {!running.has(run.stage) && run.events.length > 0 && <details className="panel initial activity">
      <summary>{t.activity} · {run.events.length}</summary>
      <div className="feed"><Feed events={run.events} /></div>
    </details>}
    </>}
  </article>;
}

export function Sidebar({ history, current, open }: {
  history: History | undefined; current: Id<"runs"> | null; open: (id: Id<"runs"> | null) => void;
}) {
  const t = useLanguage();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const items = (history ?? []).filter(item => !needle || [item.title, item.rival, item.focus].join(" ").toLowerCase().includes(needle));
  const today = day(Date.now());
  const groups = [
    { label: t.today, list: items.filter(item => day(item._creationTime) === today) },
    { label: t.earlier, list: items.filter(item => day(item._creationTime) !== today) },
  ];
  return <>
    <Brand />
    <button type="button" className="btn btn-primary" data-close onClick={() => open(null)}>
      <Plus className="icon" aria-hidden="true" />{t.newRun}
    </button>
    {!!history?.length && <label className="history-search">
      <Search className="icon" aria-hidden="true" />
      <span className="sr-only">{t.searchHistory}</span>
      <input type="search" value={query} placeholder={t.searchHistory} onChange={e => setQuery(e.target.value)} />
    </label>}
    <nav className="history" aria-label={t.history}>
      {history && !history.length && <p className="history-empty">{t.noHistory}</p>}
      {!!history?.length && !items.length && <p className="history-empty">{t.noMatch}</p>}
      {groups.map(({ label, list }) => list.length > 0 && <Fragment key={label}>
        <h2>{label}</h2>
        {list.map(item => {
          const tone = status(item.stage);
          return <button type="button" key={item._id} className="history-item" data-close data-old={item.superseded}
            aria-current={item._id === current ? "page" : undefined} onClick={() => open(item._id)}>
            <b>{item.title}</b>
            <span>{subtitle(item, t)}</span>
            <small>
              <time>{when(item._creationTime, t)}</time>
              <i className="dot" data-tone={toneAttr[tone]} aria-hidden="true" /><span className="sr-only">{t.tone[tone]}</span>
            </small>
          </button>;
        })}
      </Fragment>)}
    </nav>
    <SidebarFoot>
      <a href="/demo"><Bookmark className="icon" aria-hidden="true" />{t.recorded}</a>
    </SidebarFoot>
  </>;
}

function Start({ owner, history, open }: { owner: string; history: History | undefined; open: (id: Id<"runs">) => void }) {
  const t = useLanguage();
  const start = useMutation(api.runs.start);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const value = text.trim();
  const link = /^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(value);
  const domain = link ? value.replace(/^https?:\/\//i, "").split(/[/?#]/)[0].replace(/^www\./i, "") : "";

  async function submit() {
    if (!owner || busy) return;
    if (!value) {
      setError("กรุณาใส่เว็บไซต์หรืออธิบายธุรกิจ");
      return;
    }
    setError("");
    setBusy(true);
    try {
      open(await start({ owner, website: link, input: value, language: t.lang }));
    } catch (e) {
      setError(e instanceof ConvexError ? String(e.data) : "เริ่มงานไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setBusy(false);
    }
  }
  const fill = (next: string) => { setText(next); setError(""); };

  return <section className="start">
    <h1 className="hero">{t.headline}<span>{t.emphasis}</span></h1>
    <p className="lede">{t.intro}</p>
    <form className="composer" aria-busy={busy} noValidate onSubmit={e => { e.preventDefault(); void submit(); }}>
      <label>
        {link ? <Link2 className="icon" aria-hidden="true" /> : <PenLine className="icon" aria-hidden="true" />}
        <span className="sr-only">{t.input}</span>
        <textarea rows={1} maxLength={1500} value={text} disabled={busy} placeholder={t.inputHint} autoCapitalize="none"
          spellCheck={!link} aria-describedby="composer-hint" aria-invalid={error ? true : undefined}
          onChange={e => fill(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); }
          }} />
      </label>
      <button className="btn btn-primary" disabled={busy || !owner}>
        {busy ? t.starting : t.create}<ArrowRight className="icon" aria-hidden="true" />
      </button>
    </form>
    <p className="composer-hint" id="composer-hint" aria-live="polite">
      {error ? <span role="alert">{notice(error, t.lang)}</span> : link ? t.willRead(domain) : value ? t.willDescribe : t.canEdit}
    </p>
    <div className="examples">
      <button type="button" disabled={busy} onClick={() => fill(example)}><Link2 className="icon" aria-hidden="true" />{t.example}</button>
      {t.ideas.map(idea => <button type="button" key={idea} disabled={busy} onClick={() => fill(idea)}>
        <PenLine className="icon" aria-hidden="true" />{idea}
      </button>)}
    </div>
    {!!history?.length && <section className="recent" aria-labelledby="recent-title">
      <div className="section-head"><h2 id="recent-title">{t.recent}</h2></div>
      <div className="recent-list">{history.slice(0, 4).map(item => <button type="button" key={item._id} onClick={() => open(item._id)}>
        <b>{item.website && <Favicon domain={item.title} />}<span>{item.title}</span></b>
        <span>{subtitle(item, t)}</span>
        <small><time>{when(item._creationTime, t)}</time><StatusChip stage={item.stage} /></small>
      </button>)}</div>
    </section>}
    <p className="footnote">{t.privacy}</p>
  </section>;
}

function Workspace({ aiConfigured }: { aiConfigured: boolean }) {
  const t = useLanguage();
  const [owner, setOwner] = useState("");
  const [id, setId] = useState<Id<"runs"> | null>(null);
  const [error, setError] = useState("");
  const ai = useQuery(api.setup.status)?.openRouterConfigured ?? aiConfigured;
  const history = useQuery(api.runs.history, owner ? { owner } : "skip");
  const run = useQuery(api.runs.get, id && owner ? { id, owner } : "skip");

  useEffect(() => {
    try {
      const token = localStorage.getItem(accessKey) || Array.from(crypto.getRandomValues(new Uint8Array(32)),
        value => value.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(accessKey, token);
      setOwner(token);
      setId(localStorage.getItem(currentKey) as Id<"runs"> | null);
      function sync(event: StorageEvent) {
        if (event.key === currentKey) setId(event.newValue as Id<"runs"> | null);
      }
      window.addEventListener("storage", sync);
      return () => window.removeEventListener("storage", sync);
    } catch {
      setError("โปรดอนุญาตพื้นที่เก็บข้อมูลของเว็บเพื่อเปิดรายงานในเบราว์เซอร์นี้");
    }
  }, []);

  function open(next: Id<"runs"> | null) {
    setError("");
    setId(next);
    if (next) localStorage.setItem(currentKey, next);
    else localStorage.removeItem(currentKey);
  }

  return <AppShell sidebar={<Sidebar history={history} current={id} open={open} />}>
    {error && <p role="alert">{notice(error, t.lang)}</p>}
    {!id ? <Start owner={owner} history={history} open={open} />
      : run ? <Run key={run._id} run={run} owner={owner} open={open} ai={ai} />
      : <p className="note" role="status">{run === null ? t.missing : t.loading}</p>}
  </AppShell>;
}

export default function Research({ aiConfigured }: { aiConfigured: boolean }) {
  const [client] = useState(() => new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!));
  return <ConvexProvider client={client}><Workspace aiConfigured={aiConfigured} /></ConvexProvider>;
}
