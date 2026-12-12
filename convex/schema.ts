import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const nullableText = v.union(v.null(), v.string());
export const language = v.optional(v.union(v.literal("th"), v.literal("en")));
const source = {
  url: v.string(), domain: v.string(), title: v.string(), excerpt: v.string(),
  image: nullableText, date: nullableText,
};
export const site = v.object(source);
// th/en are short Exa summaries of the page; what/audience/pricing are verbatim page excerpts.
const brief = v.object({ th: v.string(), en: v.string(), what: v.string(), audience: v.string(), pricing: v.string() });
// secure: the homepage answered over HTTPS with a valid certificate when it was suggested.
export const candidate = v.object({ ...source, matches: v.array(v.string()), brief: v.optional(brief), secure: v.optional(v.boolean()) });
export const profile = v.object({
  value: v.string(), customers: v.string(), revenue: v.string(), channels: v.string(),
  costs: v.string(), activities: v.string(), partners: v.string(),
});
const field = v.union(v.literal("value"), v.literal("customers"), v.literal("revenue"), v.literal("channels"),
  v.literal("costs"), v.literal("activities"), v.literal("partners"));
const choice = v.object({ label: v.string(), detail: v.string() });
const asked = v.object({ question: v.string(), options: v.array(choice) });
export const questions = v.array(v.object({
  field, question: v.string(), options: v.array(choice), th: v.optional(asked), en: v.optional(asked),
}));
export const row = v.object({
  site, price: v.union(v.null(), v.object({ ...source, amount: nullableText, rank: v.number() })),
  docs: v.array(site), threads: v.array(site), priceFailed: v.boolean(), communityFailed: v.boolean(),
});
const prose = {
  finding: v.string(), objection: v.string(), nextTest: v.string(), stopIf: v.string(), oneTime: v.string(), recurring: v.string(),
};
const reference = v.object({ id: v.string(), quote: v.string(), url: v.string(), domain: v.string(), product: v.string() });
const branch = v.object({ condition: v.string(), action: v.string(), test: v.string() });
export const hypothesis = v.object({ th: v.array(branch), en: v.array(branch) });
export const analysis = v.union(
  // references: quotes verified for one side only; hypothesis: simulated what-ifs, never findings.
  v.object({ available: v.literal(false), reason: v.string(), references: v.optional(v.array(reference)), hypothesis: v.optional(hypothesis) }),
  v.object({
    available: v.literal(true), model: v.string(), ...prose,
    status: v.union(v.literal("supported"), v.literal("conflicting"), v.literal("uncertain")),
    references: v.array(reference),
    translation: v.optional(v.object({ language: v.union(v.literal("th"), v.literal("en")), ...prose })),
  }),
);
export const stage = v.union(
  v.literal("profiling"), v.literal("review"), v.literal("discovery"), v.literal("choose"),
  v.literal("research"), v.literal("analysis"), v.literal("done"), v.literal("partial"),
);

// Old runs keep inline evidence; new runs store it separately from the history list.
export default defineSchema({
  events: defineTable({ runId: v.id("runs"), at: v.number(), text: v.string() })
    .index("by_run", ["runId"]),
  sources: defineTable({ runId: v.id("runs"), position: v.number(), evidence: row })
    .index("by_run", ["runId", "position"]),
  runs: defineTable({
    owner: v.string(), input: v.string(), website: v.boolean(), stage, language,
    revision: v.optional(v.number()), supersededBy: v.optional(v.id("runs")),
    answers: v.optional(v.number()),
    own: v.optional(site), profile: v.optional(profile), questions: v.optional(questions), focus: v.string(),
    candidates: v.array(candidate), rival: v.optional(v.string()), claimUrl: v.optional(v.string()),
    // Owner-supplied pages of either business, read before the next analysis.
    extra: v.optional(v.array(v.string())),
    rows: v.array(row), analysis: v.optional(analysis), checkedAt: v.optional(v.number()),
    events: v.array(v.object({ at: v.number(), text: v.string() })),
    searches: v.number(), contents: v.number(), attempt: v.number(),
  }).index("by_owner", ["owner"]),
});
