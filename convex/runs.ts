import { HOUR, RateLimiter } from "@convex-dev/rate-limiter";
import { ConvexError, v } from "convex/values";
import { components, internal } from "./_generated/api";
import { internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { publicPage } from "../lib/evidence";
import { analysis, candidate, hypothesis, language, profile, questions, row, site, stage } from "./schema";

const limits = new RateLimiter(components.rateLimiter, {
  reports: { kind: "token bucket", rate: 20, period: HOUR, capacity: 5 },
  corrections: { kind: "token bucket", rate: 40, period: HOUR, capacity: 6 },
  followUps: { kind: "token bucket", rate: 20, period: HOUR, capacity: 4 },
});
const access = { owner: v.string(), id: v.id("runs") };
const event = (text: string) => ({ at: Date.now(), text });

async function withEvidence(ctx: QueryCtx, run: Doc<"runs">) {
  const [events, rows] = await Promise.all([
    ctx.db.query("events").withIndex("by_run", q => q.eq("runId", run._id)).order("desc").take(24),
    ctx.db.query("sources").withIndex("by_run", q => q.eq("runId", run._id)).take(2),
  ]);
  return {
    ...run, events: [...run.events, ...events.reverse().map(({ at, text }) => ({ at, text }))].slice(-24),
    rows: rows.length ? rows.map(r => r.evidence) : run.rows,
  };
}

function validateOwner(owner: string) {
  if (!/^[a-f0-9]{64}$/.test(owner)) throw new ConvexError("เซสชันไม่ถูกต้อง");
}

async function owned(ctx: MutationCtx, id: Id<"runs">, owner: string) {
  validateOwner(owner);
  const run = await ctx.db.get(id);
  if (!run || run.owner !== owner) throw new ConvexError("ไม่พบงานในเซสชันนี้");
  return run;
}

export const history = query({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    validateOwner(owner);
    const list = await ctx.db.query("runs").withIndex("by_owner", q => q.eq("owner", owner))
      .order("desc").take(30);
    return list.map(({ _id, _creationTime, input, website, own, stage, rival, focus, analysis, revision, supersededBy }) => ({
      _id, _creationTime, stage, website, focus, revision: revision ?? 1, superseded: !!supersededBy,
      title: website ? own?.domain ?? publicPage(input)?.domain ?? input.slice(0, 60) : input.slice(0, 90),
      rival: rival ? publicPage(rival)?.domain ?? rival : undefined,
      verdict: analysis?.available ? analysis.status : undefined,
    }));
  },
});

export const get = query({
  args: access,
  handler: async (ctx, { owner, id }) => {
    validateOwner(owner);
    const run = await ctx.db.get(id);
    if (!run || run.owner !== owner) return null;
    const { owner: _, ...visible } = await withEvidence(ctx, run);
    return visible;
  },
});

export const start = mutation({
  args: { owner: v.string(), input: v.string(), website: v.boolean(), language },
  handler: async (ctx, { owner, input, website, language = "th" }): Promise<Id<"runs">> => {
    validateOwner(owner);
    const value = website ? publicPage(input.trim())?.url : input.trim();
    if (!value || value.length > 1500) throw new ConvexError("ตรวจสอบ URL สาธารณะหรือคำอธิบายธุรกิจ");
    if (!(await limits.limit(ctx, "reports")).ok) throw new ConvexError("ถึงขีดจำกัดเดโม ลองใหม่ในอีก 3 นาที");
    const id = await ctx.db.insert("runs", {
      owner, input: value, website, language, stage: "profiling", focus: "", candidates: [], rows: [],
      events: [], revision: 1, answers: 0, searches: 0, contents: 0, attempt: 0,
    });
    await ctx.db.insert("events", { runId: id, ...event(website ? "เริ่มอ่านเว็บไซต์" : "รับข้อมูลจากเจ้าของแล้ว") });
    await ctx.scheduler.runAfter(0, internal.research.work, { id, attempt: 0 });
    return id;
  },
});

async function schedule(ctx: MutationCtx, run: Doc<"runs">, next: Doc<"runs">["stage"],
  text: string, changes: Partial<Pick<Doc<"runs">, "focus" | "rival" | "profile" | "claimUrl" | "language" | "extra">>) {
  const attempt = run.attempt + 1;
  await ctx.db.patch(run._id, { ...changes, stage: next, attempt });
  await ctx.db.insert("events", { runId: run._id, ...event(text) });
  await ctx.scheduler.runAfter(0, internal.research.work, { id: run._id, attempt });
}

function validateRival(raw: string, run: Doc<"runs">) {
  const rival = publicPage(raw.trim());
  if (!rival || rival.domain === run.own?.domain) throw new ConvexError("ระบุเว็บไซต์คู่แข่งที่ต่างจากเว็บของคุณ");
  return rival.url;
}

export const confirm = mutation({
  args: { ...access, language, profile, focus: v.string(), rival: v.string(), claimUrl: v.optional(v.string()) },
  handler: async (ctx, args): Promise<void> => {
    const run = await owned(ctx, args.id, args.owner);
    if (run.stage !== "review") throw new ConvexError("โปรไฟล์นี้ไม่อยู่ในขั้นยืนยัน");
    if (!args.profile.value.trim() || Object.values(args.profile).some(x => x.length > 1500)
      || !args.focus.trim() || args.focus.length > 150) throw new ConvexError("กรุณาระบุสินค้าและโจทย์ที่ต้องการตรวจสอบ");
    const rival = args.rival.trim() ? validateRival(args.rival, run) : undefined;
    const claim = args.claimUrl?.trim() ? publicPage(args.claimUrl.trim()) : undefined;
    if (claim === null || (claim && (!rival || claim.domain !== publicPage(rival)?.domain || claim.url === rival))) {
      throw new ConvexError("หน้าคำกล่าวอ้างต้องเป็นอีกหน้าหนึ่งของเว็บไซต์คู่แข่ง");
    }
    await schedule(ctx, run, rival ? "research" : "discovery",
      rival ? "ยืนยันโปรไฟล์แล้ว · ตรวจคู่แข่งที่ระบุ" : "ยืนยันโปรไฟล์แล้ว · ค้นหาคู่แข่ง",
      { profile: args.profile, focus: args.focus.trim(), rival, claimUrl: claim?.url, language: args.language ?? run.language });
  },
});

export const choose = mutation({
  args: { ...access, language, rival: v.string() },
  handler: async (ctx, args): Promise<void> => {
    const run = await owned(ctx, args.id, args.owner);
    if (run.stage !== "choose") throw new ConvexError("เลือกคู่แข่งไปแล้ว");
    await schedule(ctx, run, "research", "เลือกคู่แข่งแล้ว · ตรวจหลักฐานสองฝั่ง", {
      rival: validateRival(args.rival, run), language: args.language ?? run.language,
    });
  },
});

export const revise = mutation({
  args: { ...access, language },
  handler: async (ctx, { owner, id, language }): Promise<Id<"runs">> => {
    const run = await owned(ctx, id, owner);
    if (run.supersededBy) return run.supersededBy;
    if (!run.profile || !run.own || !["done", "partial"].includes(run.stage)) {
      throw new ConvexError("โปรไฟล์นี้ไม่อยู่ในขั้นยืนยัน");
    }
    if (!(await limits.limit(ctx, "reports")).ok) throw new ConvexError("ถึงขีดจำกัดเดโม ลองใหม่ในอีก 3 นาที");
    const next = await ctx.db.insert("runs", {
      owner, input: run.input, website: run.website, language: language ?? run.language, stage: "review",
      own: run.own, profile: run.profile, questions: run.questions, revision: (run.revision ?? 1) + 1,
      focus: run.focus, rival: run.rival, claimUrl: run.claimUrl,
      candidates: [], rows: [], events: [], searches: 0, contents: 0, answers: 0, attempt: 0,
    });
    await ctx.db.insert("events", { runId: next, ...event("ตรวจฉบับแก้ไขก่อนยืนยัน") });
    await ctx.db.patch(id, { supersededBy: next });
    return next;
  },
});

export const retryAnalysis = mutation({
  args: { ...access, language },
  handler: async (ctx, { owner, id, language }): Promise<void> => {
    const run = await withEvidence(ctx, await owned(ctx, id, owner));
    if (run.stage !== "partial" || run.rows.length !== 2 || run.analysis?.available || run.attempt >= 5 || run.supersededBy) {
      throw new ConvexError("ไม่สามารถวิเคราะห์รอบนี้ซ้ำได้");
    }
    await schedule(ctx, run, "analysis", "วิเคราะห์จากหลักฐานที่บันทึกไว้", { language: language ?? run.language });
  },
});

export const addEvidence = mutation({
  args: { ...access, language, urls: v.array(v.string()) },
  handler: async (ctx, { owner, id, language, urls }): Promise<void> => {
    const run = await withEvidence(ctx, await owned(ctx, id, owner));
    if (run.stage !== "partial" || run.rows.length !== 2 || run.analysis?.available || run.attempt >= 6 || run.supersededBy) {
      throw new ConvexError("ไม่สามารถวิเคราะห์รอบนี้ซ้ำได้");
    }
    const domains = run.rows.map(r => r.site.domain);
    const wanted = [...new Set(urls.map(url => url.trim()).filter(Boolean))];
    const pages = [...new Set(wanted.map(url => publicPage(url)).filter(page => !!page && domains.includes(page.domain))
      .map(page => page!.url))];
    if (!wanted.length || wanted.length > 3 || pages.length !== wanted.length || run.contents + pages.length > 9) {
      throw new ConvexError("วางลิงก์หน้าเว็บของสองธุรกิจนี้ได้สูงสุด 3 ลิงก์");
    }
    if (!(await limits.limit(ctx, "followUps")).ok) throw new ConvexError("ถึงขีดจำกัดเดโม ลองใหม่ในอีก 3 นาที");
    await schedule(ctx, run, "analysis", "เพิ่มลิงก์หลักฐานแล้ว · วิเคราะห์ใหม่", { extra: pages, language: language ?? run.language });
  },
});

export const allowSimulation = internalMutation({
  args: access,
  handler: async (ctx, { owner, id }) => {
    const run = await withEvidence(ctx, await owned(ctx, id, owner));
    if (run.stage !== "partial" || run.analysis?.available !== false || run.rows.length !== 2 || run.supersededBy) return null;
    if (!(await limits.limit(ctx, "followUps")).ok) return null;
    return { rows: run.rows, focus: run.focus, profile: run.profile };
  },
});

export const saveHypothesis = internalMutation({
  args: { id: v.id("runs"), hypothesis },
  handler: async (ctx, { id, hypothesis }) => {
    const run = await ctx.db.get(id);
    if (!run || run.analysis?.available !== false || run.stage !== "partial") return;
    await ctx.db.patch(id, { analysis: { ...run.analysis, hypothesis } });
    await ctx.db.insert("events", { runId: id, ...event("จำลองแนวทางจากสมมติฐานแล้ว") });
  },
});

export const allowCorrection = internalMutation({
  args: access,
  handler: async (ctx, { owner, id }) => {
    const run = await owned(ctx, id, owner);
    return run.stage === "review" && (await limits.limit(ctx, "corrections")).ok;
  },
});

export const read = internalQuery({
  args: { id: v.id("runs") },
  handler: async (ctx, { id }) => {
    const run = await ctx.db.get(id);
    return run && withEvidence(ctx, run);
  },
});

export const update = internalMutation({
  args: {
    id: v.id("runs"), attempt: v.number(), text: v.string(), expected: stage,
    patch: v.object({
      stage: v.optional(stage), own: v.optional(site), profile: v.optional(profile), questions: v.optional(questions),
      candidates: v.optional(v.array(candidate)), rows: v.optional(v.array(row)),
      checkedAt: v.optional(v.number()), analysis: v.optional(analysis),
      searches: v.optional(v.number()), contents: v.optional(v.number()), answers: v.optional(v.number()),
      extra: v.optional(v.array(v.string())),
    }),
  },
  handler: async (ctx, { id, attempt, text, patch, expected }) => {
    const run = await ctx.db.get(id);
    if (!run || attempt !== run.attempt || expected !== run.stage || run.supersededBy) return;
    const { rows, ...changes } = patch;
    if (rows) {
      const stored = await ctx.db.query("sources").withIndex("by_run", q => q.eq("runId", id)).take(2);
      for (const evidence of rows) {
        const position = evidence.site.domain === run.own?.domain ? 0 : 1;
        const existing = stored.find(s => s.position === position);
        if (existing) await ctx.db.patch(existing._id, { evidence });
        else await ctx.db.insert("sources", { runId: id, position, evidence });
      }
    }
    await ctx.db.patch(id, changes);
    await ctx.db.insert("events", { runId: id, ...event(text) });
  },
});
