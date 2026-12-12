import { test } from "node:test";
import assert from "node:assert/strict";
import { convexTest } from "convex-test";
import { api, internal } from "../convex/_generated/api.js";
import schema from "../convex/schema.ts";
import limiter from "../node_modules/@convex-dev/rate-limiter/dist/component/schema.js";
import saved from "../app/recording.json" with { type: "json" };

const owner = "a".repeat(64);
const profile = { value: "Event registration", customers: "", revenue: "", channels: "", costs: "", activities: "", partners: "" };
function sandbox(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const convex = convexTest(schema, {
    "./_generated/api.js": () => import("../convex/_generated/api.js"),
    "./runs.ts": () => import("../convex/runs.ts"),
    "./research.ts": () => import("../convex/research.ts"),
  });
  convex.registerComponent("rateLimiter", limiter, {
    "./_generated/api.js": () => import("../node_modules/@convex-dev/rate-limiter/dist/component/_generated/api.js"),
    "./lib.js": () => import("../node_modules/@convex-dev/rate-limiter/dist/component/lib.js"),
  });
  return convex;
}

test("revision preserves the original, stale writes and repeat clicks do not replace evidence", async t => {
  const c = sandbox(t);
  const id = await c.run(ctx => ctx.db.insert("runs", {
    owner, input: saved.own.url, website: true, stage: "research", focus: "payments", profile, own: saved.own,
    candidates: [], rows: [], events: [], searches: 4, contents: 3, attempt: 1,
  }));
  const access = { owner, id };
  const write = (patch, attempt = 1) => c.mutation(internal.runs.update, {
    id, expected: "research", attempt, text: "received", patch,
  });
  await write({ rows: [saved.rows[1]] });
  await write({ rows: [saved.rows[1]] });
  await write({ rows: [saved.rows[0]], stage: "done", analysis: saved.analysis });
  await write({ stage: "partial" });
  await write({ stage: "research" }, 0);
  const result = await c.query(api.runs.get, access);
  assert.deepEqual(result.rows, saved.rows);
  assert.equal(result.stage, "done");
  assert.equal(await c.query(api.runs.get, { id, owner: "b".repeat(64) }), null);
  await assert.rejects(c.mutation(api.runs.revise, { id, owner: "b".repeat(64) }));
  const next = await c.mutation(api.runs.revise, access);
  assert.equal(await c.mutation(api.runs.revise, access), next);
  const revision = await c.query(api.runs.get, { owner, id: next });
  assert.equal(revision.revision, 2);
  assert.equal(revision.stage, "review");
  assert.equal(revision.rows.length, 0);
  assert.equal(revision.searches, 0);
  assert.equal((await c.query(api.runs.get, access)).supersededBy, next);
});

test("failed analysis retries only that step and ignores a result from an older attempt", async t => {
  const c = sandbox(t);
  const id = await c.run(ctx => ctx.db.insert("runs", {
    owner, input: saved.own.url, website: true, stage: "partial", focus: "payments", profile, own: saved.own,
    candidates: [], rows: saved.rows, events: [], searches: 4, contents: 3, attempt: 1,
    analysis: { available: false, reason: "timeout" },
  }));
  await c.mutation(api.runs.retryAnalysis, { id, owner });
  await assert.rejects(c.mutation(api.runs.retryAnalysis, { id, owner }));
  await c.mutation(internal.runs.update, {
    id, attempt: 1, expected: "analysis", text: "late", patch: { stage: "done", analysis: saved.analysis },
  });
  const result = await c.query(api.runs.get, { id, owner });
  assert.equal(result.stage, "analysis");
  assert.equal(result.attempt, 2);
  assert.equal(result.searches, 4);
  assert.equal(result.contents, 3);
  assert.deepEqual(result.rows, saved.rows);
});

test("pasted links must belong to the two businesses, and hypotheses attach only to an unconcluded report", async t => {
  const c = sandbox(t);
  const id = await c.run(ctx => ctx.db.insert("runs", {
    owner, input: saved.own.url, website: true, stage: "partial", focus: "payments", profile, own: saved.own,
    candidates: [], rows: saved.rows, events: [], searches: 4, contents: 3, attempt: 1,
    analysis: { available: false, reason: "one side" },
  }));
  const [own, rival] = saved.rows.map(row => row.site.domain);
  const add = urls => c.mutation(api.runs.addEvidence, { id, owner, urls });
  await assert.rejects(add([]));
  await assert.rejects(add(["https://unrelated.example/pricing"]));
  await assert.rejects(add([1, 2, 3, 4].map(n => `https://${own}/page-${n}`)));
  await assert.rejects(c.mutation(api.runs.addEvidence, { id, owner: "b".repeat(64), urls: [`https://${own}/pricing`] }));
  const branch = { condition: "ถ้า", action: "ทำ", test: "ทดลอง" };
  await c.mutation(internal.runs.saveHypothesis, { id, hypothesis: { th: [branch, branch], en: [] } });
  assert.deepEqual((await c.query(api.runs.get, { id, owner })).analysis.hypothesis.th, [branch, branch]);
  assert.ok(await c.mutation(internal.runs.allowSimulation, { id, owner }));
  assert.equal(await c.mutation(internal.runs.allowSimulation, { id, owner: "b".repeat(64) }).catch(() => null), null);
  await add([` https://help.${rival}/billing?ref=x `, `https://${own}/pricing`, `https://${own}/pricing`]);
  const run = await c.query(api.runs.get, { id, owner });
  assert.equal(run.stage, "analysis");
  assert.equal(run.attempt, 2);
  assert.deepEqual(run.extra, [`https://help.${rival}/billing`, `https://${own}/pricing`]);
  await assert.rejects(add([`https://${own}/docs`]));
  assert.equal(await c.mutation(internal.runs.allowSimulation, { id, owner }), null);
});

test("unreadable site pauses for owner details and never starts competitor search", async t => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ results: [] });
  t.after(() => { globalThis.fetch = original; });
  const c = sandbox(t);
  const id = await c.mutation(api.runs.start, { owner, input: "https://example.com", website: true });
  await c.action(internal.research.work, { id, attempt: 0 });
  const review = await c.query(api.runs.get, { id, owner });
  assert.equal(review.stage, "review");
  assert.equal(review.profile.value, "");
  assert.equal(review.searches, 0);
  await assert.rejects(c.mutation(api.runs.confirm, { id, owner, profile: review.profile, focus: "test", rival: "" }));
});
