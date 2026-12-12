// Explicit integration test: creates one demo run and consumes Exa / AI quota.
// node --env-file=.env.local tests/demo.mjs
import { ConvexClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";

if (!process.env.CONVEX_DEPLOYMENT?.startsWith("dev:")) throw Error("Use a dev deployment");
const client = new ConvexClient(process.env.NEXT_PUBLIC_CONVEX_URL);
const other = new ConvexClient(process.env.NEXT_PUBLIC_CONVEX_URL);
const owner = randomBytes(32).toString("hex");
const start = Date.now();
const automatic = process.argv.includes("--auto");
let firstStatus, firstSource, stop;
const seen = [];
try {
  const id = await client.mutation(api.runs.start, { owner,
    input: automatic ? "Online forms for workshop payments" : "https://tally.so/help/payment-forms",
    website: !automatic });
  const access = { owner, id };
  stop = other.onUpdate(api.runs.get, access, result => {
    if (result) seen.push(result.stage);
  });
  const waitFor = stages => new Promise((resolve, reject) => {
    const task = client.onUpdate(api.runs.get, access, result => {
      if (!result) return;
      firstStatus ??= Date.now() - start;
      if (result.own?.url && result.own.excerpt) firstSource ??= Date.now() - start;
      console.log(`${Date.now() - start} ms`, result.stage, result.events.at(-1).text);
      if (stages.includes(result.stage)) {
        clearTimeout(timer);
        task.unsubscribe();
        resolve(result);
      }
    }, reject);
    const timer = setTimeout(() => {
      task.unsubscribe();
      reject(Error("Timeout: " + stages.join(", ")));
    }, 80000);
  });
  const draft = await waitFor(["review", "partial"]);
  console.log("Profile:", draft.profile);
  assert.equal(draft.stage, "review");
  assert.equal(draft.searches, 0);
  assert.equal(await client.query(api.runs.get, { id, owner: randomBytes(32).toString("hex") }), null);
  const args = { ...access, profile: { ...draft.profile, value: draft.profile?.value || "Online forms for workshop payments" },
    claimUrl: automatic ? "" : "https://www.fillout.com/vs/tally",
    rival: automatic ? "" : "https://www.fillout.com/help/payment-page",
    focus: automatic ? "online form builders for event registration" : "Stripe fees commission recurring subscription payments" };
  await client.mutation(api.runs.confirm, args);
  await assert.rejects(client.mutation(api.runs.confirm, args));
  if (automatic) {
    const options = await waitFor(["choose", "partial"]);
    assert.ok(options.candidates.length > 0 && options.candidates.length <= 3);
    console.log(options.candidates.map(x => x.domain));
    await client.mutation(api.runs.choose, { ...access, rival: options.candidates[0].url });
  }
  const run = await waitFor(["done", "partial"]);
  const total = Date.now() - start;
  console.log({ firstStatus, firstSource, total, answers: run.answers, analysis: run.analysis });
  const second = await other.query(api.runs.get, access);
  assert.deepEqual(second.rows, run.rows);
  assert.ok(seen.includes("review"));
  assert.equal(run.rows.length, 2);
  const baseline = automatic ? 3 : 4;
  assert.equal(run.searches, baseline + Number(run.events.some(e => e.text === "กำลังค้นหาหลักฐานค้านเพิ่มเติม")));
  assert.equal(run.contents, draft.contents + (automatic ? 1 : 2));
  assert.ok(run.contents <= 6 && run.searches <= 5);
  const reopened = await client.query(api.runs.get, access);
  assert.deepEqual(reopened.rows, run.rows);
  assert.ok(run.rows.every(row => row.site.excerpt || row.docs.length));
  if (automatic) {
    assert.equal(run.rows[0].site.url, "");
    assert.equal(run.rows[1].site.domain, run.candidates[0].domain);
  } else {
    assert.deepEqual(run.rows.map(row => row.site.domain), ["tally.so", "fillout.com"]);
    const claim = run.rows[1].docs.find(doc => doc.url === args.claimUrl);
    assert.ok(claim?.excerpt);
    for (const page of [run.rows[0].site, claim, run.rows[1].site]) {
      console.log(page.domain, page.excerpt.match(/.{0,30}(?:commission|recurring|transaction fee|payment fee|subscription).{0,65}/gi)?.slice(0, 4));
    }
  }
  console.log("Reopened:", run.rows.map(row => [row.site.domain, row.docs.map(s => s.url)]));
  if (!automatic && process.argv.includes("--record")) {
    assert.equal(run.analysis?.available, true);
    assert.equal(run.analysis.status, "conflicting");
    assert.notEqual(run.analysis.oneTime, run.analysis.recurring);
    assert.ok(run.analysis.references.some(ref => ref.url === args.claimUrl));
    assert.match(run.analysis.finding, /[ก-๙]/);
    for (const ref of run.analysis.references) {
      const source = run.rows.flatMap(r => [r.site, ...r.docs, r.price, ...r.threads]).find(s => s?.url === ref.url);
      assert.ok(source?.excerpt.includes(ref.quote));
    }
    // Only public demo pages and the verified assessment. Never export access or run metadata.
    const { rows, language, own, claimUrl, checkedAt, analysis } = run;
    await writeFile(new URL("../app/recording.json", import.meta.url),
      JSON.stringify({ rows, language, own, claimUrl, checkedAt, analysis }, null, 2) + "\n");
  }
  if (process.argv.includes("--revise")) {
    const next = await client.mutation(api.runs.revise, access);
    assert.equal(await client.mutation(api.runs.revise, access), next);
    const revision = await client.query(api.runs.get, { owner, id: next });
    assert.equal(revision.stage, "review");
    assert.equal(revision.revision, 2);
    assert.equal(revision.rows.length, 0);
    assert.equal(revision.searches, 0);
    assert.equal((await client.query(api.runs.get, access)).supersededBy, next);
  }
} finally {
  stop?.unsubscribe();
  await other.close();
  await client.close();
}
