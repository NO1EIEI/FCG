import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { action, internalAction, env } from "./_generated/server";
import {
  analyzeEvidence, competitorSummary, correctionField, groundedBrief, groundedSummary, profileBusiness, profileSummary,
  simulate, suggestQuestions, translateAnalysis,
} from "./analysis";
import { communities, competitors, discussions, pricing, publicPage, source, type Page, type Source } from "../lib/evidence";
import { secureSite } from "../lib/https";

class ServiceError extends Error {}

async function request(endpoint: "contents" | "search", body: object): Promise<Page[]> {
  const key = env.EXA_API_KEY?.trim();
  if (!key) throw new ServiceError("ยังไม่ได้ตั้งค่าคีย์ Exa");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`https://api.exa.ai/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (response.status === 401 || response.status === 403) throw new ServiceError("Exa ไม่อนุญาตให้ใช้คีย์นี้");
    if (response.status === 402) throw new ServiceError("เครดิต Exa ไม่เพียงพอ");
    if (response.status === 429) throw new ServiceError("Exa รับคำขอมากเกินไป กรุณาลองอีกครั้ง");
    if (!response.ok) throw new ServiceError(`Exa ตอบกลับด้วยรหัส ${response.status}`);
    const data = await response.json() as { results?: Page[] };
    if (!Array.isArray(data.results)) throw new ServiceError("ไม่พบรายการผลลัพธ์จาก Exa");
    return data.results;
  } finally {
    clearTimeout(timeout);
  }
}

function search(query: string, filters: object, fresh = false, extra: object = {}) {
  return request("search", {
    query, type: "auto", numResults: 5, ...filters,
    contents: {
      highlights: { maxCharacters: fresh ? 3500 : 1300 },
      ...(fresh ? { maxAgeHours: 0, livecrawlTimeout: 5500 } : {}),
      ...extra,
    },
  });
}

function forums(site: Source, focus: string, en: string, th: string) {
  const { domains, local } = communities(site);
  return local === "th"
    ? search(`${site.domain} ${focus} ${th}`, { includeDomains: domains, userLocation: "TH" })
    : search(`${site.domain} ${focus} ${en}`, { includeDomains: domains });
}

// locale: page text used only to pick community forums, e.g. the chosen candidate's excerpt.
async function inspect(site: Source, focus: string, locale: Source = site) {
  const domain = site.domain;
  const [official, community] = await Promise.allSettled([
    search(`${domain} ${focus} official help documentation limitations pricing plans fees`, { includeDomains: [domain] }, true),
    forums(locale, focus, "user experience complaints limitations switched away alternatives",
      "รีวิว ปัญหา ประสบการณ์ใช้งาน ข้อจำกัด"),
  ]);
  const pages = official.status === "fulfilled" ? official.value : [];
  const price = pricing(pages, domain);
  const docs = pages.map(source).filter((s): s is Source =>
    !!s && s.domain === domain && s.url !== price?.url && s.url !== site.url && !!s.excerpt).slice(0, 2);
  return {
    site, price, docs,
    threads: community.status === "fulfilled" ? discussions(community.value, domain) : [],
    priceFailed: official.status === "rejected",
    communityFailed: community.status === "rejected",
  };
}

async function readSite(url: string, focus: string, summarize = false) {
  const [page] = await request("contents", {
    urls: [url], highlights: { query: focus, maxCharacters: 4500 }, extras: { imageLinks: 1 }, maxAgeHours: 0,
    ...(summarize ? { summary: profileSummary } : {}),
  });
  const item = page && source(page);
  if (!item || item.domain !== publicPage(url)?.domain) return null;
  const site = { ...item, excerpt: (page.highlights ?? []).join(" … ").replace(/\s+/g, " ").trim().slice(0, 4500) };
  return { site, summary: page.summary };
}

function emptySite(url: string, excerpt: string): Source {
  const domain = publicPage(url)?.domain ?? "เจ้าของระบุ";
  return { url, domain, title: domain, excerpt, date: null, image: null };
}

type Patch = Partial<Pick<Doc<"runs">, "stage" | "own" | "profile" | "questions" | "candidates" | "rows" |
  "checkedAt" | "analysis" | "searches" | "contents" | "answers" | "extra">>;

const provider = () => {
  const exa = env.EXA_API_KEY?.trim();
  return env.OPENROUTER_API_KEY?.trim() || (exa ? { exa } : undefined);
};

export const simulateHypothesis = action({
  args: { id: v.id("runs"), owner: v.string() },
  handler: async (ctx, { id, owner }): Promise<boolean> => {
    const run = await ctx.runMutation(internal.runs.allowSimulation, { id, owner });
    if (!run) return false;
    const hypothesis = await simulate(run.rows, run.focus, provider(), run.profile);
    if (!hypothesis) return false;
    await ctx.runMutation(internal.runs.saveHypothesis, { id, hypothesis });
    return true;
  },
});

export const classifyCorrection = action({
  args: { id: v.id("runs"), owner: v.string(), note: v.string() },
  handler: async (ctx, { id, owner, note }): Promise<keyof NonNullable<Doc<"runs">["profile"]> | null> => {
    const key = env.OPENROUTER_API_KEY?.trim();
    if (!key || !note.trim() || note.length > 300) return null;
    if (!await ctx.runMutation(internal.runs.allowCorrection, { id, owner })) return null;
    return correctionField(note.trim(), key);
  },
});

export const work = internalAction({
  args: { id: v.id("runs"), attempt: v.number() },
  handler: async (ctx, { id, attempt }): Promise<void> => {
    const run: Doc<"runs"> | null = await ctx.runQuery(internal.runs.read, { id });
    if (!run || run.attempt !== attempt) return;
    let expected = run.stage;
    const update = async (text: string, patch: Patch = {}) => {
      await ctx.runMutation(internal.runs.update, { id, attempt, text, patch, expected });
      if (patch.stage) expected = patch.stage;
    };
    const exa = env.EXA_API_KEY?.trim();
    const key = env.OPENROUTER_API_KEY?.trim() || (exa ? { exa } : undefined);
    let answers = run.answers ?? 0;
    try {
      if (run.stage === "profiling") {
        const topic = "Product, features, target customers, business model, pricing and limitations";
        const summarize = typeof key === "object";
        let contents = Number(run.website);
        const page = run.website ? await readSite(run.input, topic, summarize).catch(async e => {
          if (!summarize || !(e instanceof ServiceError) || !e.message.endsWith("400")) return null;
          contents++;
          return readSite(run.input, topic).catch(() => null);
        }) : null;
        const own = page?.site ?? (run.website ? emptySite(run.input, "") : emptySite("", run.input));
        await update(run.website ? (own.excerpt ? `อ่าน ${own.domain} แล้ว` : "อ่านเว็บไม่ได้ กรุณาเติมข้อมูลเอง")
          : "แยกข้อมูลเจ้าของออกจากหลักฐานเว็บ", { own, contents });
        const [draft, questions] = await Promise.all([
          profileBusiness(own.excerpt, typeof key === "string" ? key : undefined, run.language),
          suggestQuestions(own.excerpt, env.OPENROUTER_API_KEY?.trim(), run.language),
        ]);
        const profile = draft.available ? draft.data : groundedSummary(own.excerpt, page?.summary);
        await update(draft.available ? "AI สรุปโปรไฟล์แล้ว โปรดตรวจสอบ" : draft.reason,
          { profile, stage: "review", ...(questions?.length ? { questions } : {}) });
        return;
      }
      if (!run.profile || !run.own) return;
      const { profile, focus } = run;
      if (run.stage === "discovery") {
        const terms = `${focus} ${profile.customers.slice(0, 100)} ${profile.value.slice(0, 170)} ${profile.revenue.slice(0, 80)}`;
        await update("กำลังคัดเว็บไซต์ที่ตรงกลุ่มลูกค้า", { searches: 1 });
        const query = `Direct alternatives ${run.website ? `to ${run.own.domain}` : ""} for ${terms}`;
        const filters = { category: "company", ...(run.website ? { excludeDomains: [run.own.domain] } : {}) };
        const results = await search(query, filters, false, { summary: competitorSummary, text: { maxCharacters: 6000 } })
          .catch(e => e instanceof ServiceError && e.message.endsWith("400") ? search(query, filters) : Promise.reject(e));
        const probed = await Promise.all(competitors(results, run.own.domain, terms, 5)
          .map(async candidate => ({ ...candidate, secure: await secureSite(candidate.domain) })));
        const candidates = probed.filter(candidate => candidate.secure).slice(0, 3).map(candidate => {
          const brief = groundedBrief(results.find(page => page.url === candidate.url) ?? {});
          return brief ? { ...candidate, brief } : candidate;
        });
        await update(`พบ ${candidates.length} ตัวเลือก · กรุณาเลือกหนึ่งราย`, { candidates, stage: "choose" });
        return;
      }
      let rows = run.rows;
      if (run.stage === "research" && run.rival) {
        const rival = run.rival;
        const own = run.website ? run.own : emptySite("", profile.value);
        const ownerOnly = { site: own, docs: [], price: null, threads: [], priceFailed: false, communityFailed: false };
        const searches = run.searches + (run.website ? 4 : 2);
        const contents = run.contents + 1 + Number(!!run.claimUrl);
        if (searches > 5 || contents > 6) throw new ServiceError("ถึงขีดจำกัดการค้นหาของรายงานนี้");
        await update("ตรวจเว็บไซต์ คู่มือ ราคา และกระทู้", { searches, contents });
        const ours = run.website ? inspect(own, focus) : Promise.resolve(ownerOnly);
        const theirs = Promise.all([
          readSite(rival, `${focus} pricing features limitations`).catch(() => null),
          inspect(emptySite(rival, ""), focus, run.candidates.find(candidate => candidate.url === rival)),
          run.claimUrl
            ? readSite(run.claimUrl, `Claims about ${own.domain} compared with ${rival}: ${focus}`).catch(() => null)
            : null,
        ]).then(async ([page, data, claimPage]) => {
          const site = page?.site, claim = claimPage?.site;
          if (run.claimUrl) await update(claim?.excerpt ? "อ่านคำกล่าวอ้างจากคู่แข่งแล้ว" : "อ่านหน้าคำกล่าวอ้างไม่ได้");
          const docs = data.docs.filter(s => s.url !== rival && s.url !== claim?.url);
          if (claim?.excerpt) docs.unshift(claim);
          return { ...data, docs, site: site ?? data.site };
        });
        const ordered = await Promise.all([ours, theirs].map(async request => {
          const row = await request;
          await update(`${row.site.domain} · พบ ${row.docs.length} หน้าเพิ่มเติมและ ${row.threads.length} กระทู้`,
            { rows: [row] });
          return row;
        }));
        rows = ordered;
        // If official searches surfaced no supporting docs and there is still room
        // in this run's budget, spend the final search on counterexamples.
        if (searches < 5 && !rows.some(r => r.docs.length || r.price || r.threads.length)) {
          await update("กำลังค้นหาหลักฐานค้านเพิ่มเติม", { searches: searches + 1 });
          const rivalRow = rows[1];
          const counter = await forums(rivalRow.site, focus, "limitations complaints failed to switch",
            "ข้อจำกัด ปัญหา เลิกใช้").catch(() => null);
          if (counter) {
            rivalRow.threads = discussions(counter, rivalRow.site.domain);
            rivalRow.communityFailed = false;
            await update(`${rivalRow.site.domain} · พบ ${rivalRow.docs.length} หน้าเพิ่มเติมและ ${rivalRow.threads.length} กระทู้`,
              { rows: [rivalRow] });
          }
        }
        await update("บันทึกหลักฐานครบทั้งสองฝั่ง", { stage: "analysis", checkedAt: Date.now() });
      } else if (run.stage !== "analysis") return;
      if (run.extra?.length) {
        const pages = await request("contents", {
          urls: run.extra, highlights: { query: focus, maxCharacters: 3000 }, extras: { imageLinks: 1 }, maxAgeHours: 0,
        }).catch(() => []);
        rows = rows.map(row => {
          const known = new Set([row.site.url, row.price?.url, ...row.docs.map(doc => doc.url)]);
          const added = pages.filter(page => publicPage(page.url)?.domain === row.site.domain && !known.has(page.url));
          const price = row.price ?? pricing(added, row.site.domain);
          const docs = added.map(source).filter((s): s is Source => !!s && !!s.excerpt && s.url !== price?.url);
          return added.length ? { ...row, price, docs: [...docs, ...row.docs].slice(0, 4) } : row;
        });
        await update(`อ่านลิงก์ที่เพิ่ม ${pages.length}/${run.extra.length} หน้าแล้ว`,
          { rows, contents: run.contents + run.extra.length, extra: [] });
      }
      await update("กำลังตรวจข้อโต้แย้งกับหลักฐานสองฝั่ง", {
        answers: typeof key === "object" && rows.every(r => r.site.excerpt || r.docs.length || r.price?.excerpt || r.threads.length)
          ? ++answers : answers,
      });
      const analysis = await analyzeEvidence(rows, focus, key, profile, run.claimUrl, run.language);
      const missingClaim = run.claimUrl && !rows.some(r => r.docs.some(s => s.url === run.claimUrl));
      const partial = !analysis.available || missingClaim || rows.some(r => r.priceFailed || r.communityFailed || !r.site.excerpt);
      await update(analysis.available ? "ตรวจคำอ้างอิงและบันทึกรายงานแล้ว" : analysis.reason,
        { analysis, stage: partial ? "partial" : "done" });
      if (!analysis.available) return;
      // The report is already saved; a failed translation must not downgrade it.
      try {
        const { finding, objection, nextTest, stopIf, oneTime, recurring } = analysis;
        const target = run.language === "en" ? "th" : "en";
        const translation = await translateAnalysis({ finding, objection, nextTest, stopIf, oneTime, recurring }, key, target);
        if (translation) {
          await update(target === "en" ? "แปลผลเป็นภาษาอังกฤษแล้ว" : "แปลผลเป็นภาษาไทยแล้ว",
            { analysis: { ...analysis, translation }, ...(typeof key === "object" ? { answers: ++answers } : {}) });
        }
      } catch {}
    } catch (e) {
      await update(e instanceof ServiceError ? e.message : "งานบางส่วนไม่สำเร็จ เก็บข้อมูลที่ได้ไว้แล้ว",
        { stage: run.stage === "discovery" ? "choose" : "partial" });
    }
  },
});
