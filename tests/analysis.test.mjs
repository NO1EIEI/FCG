import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeEvidence, profileBusiness, groundedBrief, groundedSummary, locate, simulate, suggestQuestions, translateAnalysis,
} from "../convex/analysis.ts";
import saved from "../app/recording.json" with { type: "json" };

const rows = ["example.com", "example.org"].map(domain => ({
  site: { domain, url: `https://${domain}`, excerpt: `Original evidence from ${domain}` },
  docs: [], price: null, threads: [],
}));
const reply = {
  finding: "ข้อแตกต่าง", status: "supported", objection: "ทางเลือก",
  nextTest: "สัมภาษณ์", stopIf: "ไม่มีความต้องการ", oneTime: "ครั้งเดียว", recurring: "รายเดือน",
  references: rows.map((row, i) => ({ id: `S${i}_0`, quote: row.site.excerpt })),
};

function mock(t, result) {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(result) } }],
  }));
}

test("no model request without a configured key", async t => {
  mock(t, reply);
  assert.equal((await profileBusiness("source")).available, false);
  assert.equal((await analyzeEvidence(rows, "test")).available, false);
  assert.equal(fetch.mock.callCount(), 0);
});

test("grounded results keep real source URLs and both scenarios", async t => {
  mock(t, reply);
  const result = await analyzeEvidence(rows, "test", "mock");
  assert.equal(result.available, true);
  assert.equal(result.references[1].url, rows[1].site.url);
  assert.equal(result.oneTime, reply.oneTime);
  assert.equal(result.recurring, reply.recurring);
});

test("unverified competitor claim cannot become a supported conclusion", async t => {
  mock(t, reply);
  const result = await analyzeEvidence(rows, "test", "mock", undefined, "https://example.org/comparison");
  assert.equal(result.status, "uncertain");
});

test("reject invented quotes and one-sided results", async t => {
  mock(t, { ...reply, references: [reply.references[0], { id: "S1_0", quote: "invented evidence" }] });
  assert.equal((await analyzeEvidence(rows, "test", "mock")).available, false);
  fetch.mock.restore();
  mock(t, { ...reply, references: [reply.references[0]] });
  assert.equal((await analyzeEvidence(rows, "test", "mock")).available, false);
});

test("invalid profile response falls back to manual review", async t => {
  mock(t, { value: "sample" });
  assert.equal((await profileBusiness("public product", "mock")).available, false);
});

test("an unreadable page and missing data stay empty until the owner fills them in", () => {
  assert.deepEqual(Object.values(groundedSummary("")), Array(7).fill(""));
  const raw = "Build online forms. Available through a public marketplace.";
  const draft = groundedSummary(raw, JSON.stringify({
    value: "Build online forms.", customers: "5 million users", channels: "Available through a public marketplace.",
    partners: "", activities: "", revenue: "$6m ARR", costs: "unknown",
  }));
  assert.equal(draft.customers, "");
  assert.equal(draft.revenue, "");
  assert.equal(draft.channels, "Available through a public marketplace.");
  assert.deepEqual(groundedSummary(raw, "malformed"), groundedSummary(raw));
});

test("Exa Answer only quotes the selected stored passages; removed claim cannot stay verified", async t => {
  const { references, ...decision } = reply;
  t.mock.method(globalThis, "fetch", async () => Response.json({ answer: decision }));
  const focus = "Stripe fees commission recurring subscription payments";
  const result = await analyzeEvidence(saved.rows, focus, { exa: "test" }, undefined, saved.claimUrl);
  assert.equal(result.status, "conflicting");
  assert.ok(result.references.some(r => r.url === saved.claimUrl));
  assert.match(result.oneTime, /Stripe/);
  assert.match(result.recurring, /5 ราย/);
  const edited = structuredClone(saved.rows);
  const comparison = edited[1].docs.find(d => d.url === saved.claimUrl);
  comparison.excerpt = comparison.excerpt.replace(/No payment commission \| Free \| \$?\d+\/mo/, "No payment commission | Free | Free");
  edited[0].site.excerpt = edited[0].site.excerpt.replaceAll(/We don.t support collecting recurring payments\./g, "We support collecting recurring payments.");
  const changed = await analyzeEvidence(edited, focus, { exa: "test" }, undefined, saved.claimUrl);
  assert.equal(changed.status, "supported");
  assert.equal(changed.oneTime, reply.oneTime);
  assert.equal(changed.recurring, reply.recurring);
  edited[1].docs = edited[1].docs.filter(d => d.url !== saved.claimUrl);
  assert.equal((await analyzeEvidence(edited, focus, { exa: "test" }, undefined, saved.claimUrl)).status, "uncertain");
});

test("owner notes and community quotes alone cannot become verified claims", async t => {
  mock(t, reply);
  const notes = structuredClone(rows);
  notes[0].site.url = "";
  assert.equal((await analyzeEvidence(notes, "compare", "test")).status, "uncertain");
});

test("competitor briefs keep only verbatim excerpts and overviews in the right language with stated numbers", () => {
  const page = {
    text: "Jotform is an online form builder.\nIt is used by small businesses and schools. Plans start at $34 per month.",
    summary: JSON.stringify({
      overview_th: "Jotform เป็นเครื่องมือสร้างแบบฟอร์มออนไลน์ เริ่มต้น $34 ต่อเดือน",
      overview_en: "Jotform is an online form builder trusted by 25 million users.",
      what: "Jotform is an online form builder.", audience: "Used by every Fortune 500 company.",
      pricing: "Plans start at  $34 per month.",
    }),
  };
  assert.deepEqual(groundedBrief(page), {
    th: "Jotform เป็นเครื่องมือสร้างแบบฟอร์มออนไลน์ เริ่มต้น $34 ต่อเดือน", en: "",
    what: "Jotform is an online form builder.", audience: "", pricing: "Plans start at $34 per month.",
  });
  const swapped = JSON.stringify({ overview_th: "An online form builder.", overview_en: "เครื่องมือสร้างแบบฟอร์ม", what: "", audience: "", pricing: "" });
  assert.equal(groundedBrief({ ...page, summary: swapped }), undefined);
  assert.equal(groundedBrief({ ...page, summary: "not json" }), undefined);
  assert.equal(groundedBrief({ text: page.text }), undefined);
  const question = JSON.stringify({ overview_th: "", overview_en: "", what: "", audience: "Looking for a Google Forms alternative?", pricing: "" });
  assert.equal(groundedBrief({ text: "Looking for a Google Forms alternative? Try us.", summary: question }), undefined);
});

test("AI questions come in both languages and drop a variant written in the wrong language", async t => {
  mock(t, { questions: [
    { field: "customers", question_th: "ใครเป็นลูกค้าหลัก", question_en: "Who is your main customer?", options: [
      { label_th: "ร้านค้าออนไลน์", detail_th: "เน้นการขายครั้งเดียว", label_en: "Online shops", detail_en: "Focus on one-off sales" },
      { label_th: "สตูดิโอสมาชิก", detail_th: "เน้นรายเดือน", label_en: "Membership studios", detail_en: "Focus on monthly billing" },
    ] },
    { field: "revenue", question_th: "How do you charge?", question_en: "How do you charge?", options: [
      { label_th: "Monthly", detail_th: "Recurring", label_en: "Monthly", detail_en: "Recurring" },
      { label_th: "One-off", detail_th: "Single sale", label_en: "One-off", detail_en: "Single sale" },
    ] },
  ] });
  const [customers, revenue] = await suggestQuestions("Online forms", "mock", "th");
  assert.equal(customers.question, "ใครเป็นลูกค้าหลัก");
  assert.equal(customers.en.question, "Who is your main customer?");
  assert.deepEqual(customers.en.options.map(o => o.label), ["Online shops", "Membership studios"]);
  assert.equal(revenue.th, undefined);
  assert.equal(revenue.question, "How do you charge?");
  assert.match(JSON.parse(fetch.mock.calls[0].arguments[1].body).messages[0].content, /_th in Thai and fields ending in _en in English/);
});

test("translations keep the meaning checkable: right language, no new numbers, max reasoning effort", async t => {
  const original = { finding: "ข้อสรุป 29/mo", objection: "ข้อค้าน", nextTest: "สัมภาษณ์ 5 ราย", stopIf: "หยุด", oneTime: "ครั้งเดียว", recurring: "รายเดือน" };
  const english = { finding: "Finding 29/mo", objection: "Objection", nextTest: "Interview 5 sellers", stopIf: "Stop", oneTime: "One-off", recurring: "Monthly" };
  mock(t, english);
  assert.deepEqual(await translateAnalysis(original, "mock", "en"), { language: "en", ...english });
  const body = JSON.parse(fetch.mock.calls[0].arguments[1].body);
  assert.equal(body.reasoning.effort, "max");
  assert.ok(body.max_tokens >= 16384);
  fetch.mock.restore();
  mock(t, { ...english, nextTest: "Interview 50 sellers" });
  assert.equal(await translateAnalysis(original, "mock", "en"), undefined);
  fetch.mock.restore();
  mock(t, { ...english, stopIf: "หยุด" });
  assert.equal(await translateAnalysis(original, "mock", "en"), undefined);
  assert.equal(await translateAnalysis(original, undefined, "en"), undefined);
});

test("the model receives the chosen language, while source quotes stay verbatim", async t => {
  mock(t, reply);
  await profileBusiness("sample", "mock", "en");
  const en = await analyzeEvidence(rows, "pricing", "mock", undefined, undefined, "en");
  await analyzeEvidence(rows, "pricing", "mock");
  const prompts = fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body).messages[0].content);
  assert.match(prompts[0], /in English/);
  assert.match(prompts[1], /in English/);
  assert.match(prompts[2], /in Thai/);
  assert.ok(prompts.slice(1).every(prompt => /never translate a quote/.test(prompt) && /คงภาษาต้นฉบับ/.test(prompt)));
  assert.equal(en.references[0].quote, rows[0].site.excerpt);
});

test("quotes match through typography, markdown, case, spacing or 70% word overlap, and keep the source wording", () => {
  const excerpt = "## Pricing\n| **No payment commission** | Free |\nWe don’t   support collecting\nrecurring payments. Upgrade anytime.";
  assert.equal(locate(excerpt, "we don't support collecting recurring payments."), "We don’t   support collecting\nrecurring payments.");
  assert.equal(locate(excerpt, "No payment commission | Free"), "No payment commission** | Free");
  assert.equal(locate(excerpt, "We do not support collecting recurring payments"), "We don’t   support collecting\nrecurring payments.");
  assert.equal(locate(excerpt, "เราไม่รองรับการเก็บเงินแบบรายเดือนซ้ำ"), undefined);
  assert.equal(locate(excerpt, "No commission fee"), undefined);
  assert.equal(locate(excerpt, "We support collecting one-time payments only today"), undefined);
});

test("the citation guard re-attributes a mis-cited quote, shows one verified side, and doubts a dropped quote", async t => {
  const pair = [
    { ...rows[0], site: { ...rows[0].site, excerpt: "Example.com offers “unlimited forms” on every plan, including Free." } },
    { ...rows[1], site: { ...rows[1].site, excerpt: "Example.org limits the Free plan to 10 forms per workspace." } },
  ];
  const valid = [
    { id: "S1_0", quote: 'example.com offers "unlimited forms" on every plan' },
    { id: "S1_0", quote: "Example.org limits the Free plan to 10 forms\n per workspace." },
  ];
  mock(t, { ...reply, references: valid });
  const result = await analyzeEvidence(pair, "test", "mock");
  assert.equal(result.status, "supported");
  assert.deepEqual(result.references.map(r => [r.url, r.quote]), [
    [pair[0].site.url, "Example.com offers “unlimited forms” on every plan"],
    [pair[1].site.url, "Example.org limits the Free plan to 10 forms per workspace."],
  ]);
  fetch.mock.restore();
  mock(t, { ...reply, references: [valid[1], { id: "S0_0", quote: "Example.com เสนอฟอร์มแบบไม่จำกัดในทุกแผน" }] });
  const partial = await analyzeEvidence(pair, "test", "mock");
  assert.equal(partial.available, false);
  assert.match(partial.reason, /ฝั่งเดียว/);
  assert.deepEqual(partial.references.map(r => r.domain), ["example.org"]);
  fetch.mock.restore();
  mock(t, { ...reply, references: [...valid, { id: "S0_0", quote: "Example.com refunds every unhappy customer within 30 days" }] });
  const doubtful = await analyzeEvidence(pair, "test", "mock");
  assert.equal(doubtful.available, true);
  assert.equal(doubtful.status, "uncertain");
  assert.equal(doubtful.references.length, 2);
});

test("hypothesis mode keeps only what-ifs in the right language without invented numbers", async t => {
  const pair = [
    { ...rows[0], site: { ...rows[0].site, excerpt: "Example.com offers unlimited forms on every plan." } },
    { ...rows[1], site: { ...rows[1].site, excerpt: "Example.org limits the Free plan to 10 forms per workspace." } },
  ];
  const branch = (th, en) => ({
    condition_th: th[0], action_th: th[1], test_th: th[2], condition_en: en[0], action_en: en[1], test_en: en[2],
  });
  const branches = [
    branch(["ถ้า example.org จำกัดแผนฟรีที่ 10 ฟอร์มจริง", "ชูฟอร์มไม่จำกัดในหน้าแรก", "ให้ผู้ใช้ 20 คนลองหน้าแลนดิ้งใน 1 สัปดาห์"],
      ["If example.org really caps the Free plan at 10 forms", "Lead with unlimited forms on the homepage", "Show a landing page to 20 people for 1 week"]),
    branch(["ถ้ายังไม่มีข้อจำกัดนี้", "ทดลองเน้นความง่ายแทน", "สัมภาษณ์ลูกค้า 5 ราย"],
      ["If there is no such limit yet", "Test an ease-of-use message instead", "Interview 5 customers"]),
    branch(["ถ้า example.org คิดเงิน 99 บาท", "ลดราคา", "ทดสอบราคา"], ["If example.org charges 99 baht", "Cut prices", "Test prices"]),
    branch(["ถ้าลูกค้าไม่สนใจจำนวนฟอร์ม", "เน้นเทมเพลต", "ทดสอบโฆษณา 2 แบบ"], ["ถ้าลูกค้าไม่สนใจ", "เน้นเทมเพลต", "ทดสอบ"]),
  ];
  mock(t, { branches });
  const result = await simulate(pair, "จำนวนฟอร์ม", "mock");
  assert.deepEqual(result.th.map(b => b.condition), [branches[0].condition_th, branches[1].condition_th, branches[3].condition_th]);
  assert.deepEqual(result.en.map(b => b.condition), [branches[0].condition_en, branches[1].condition_en]);
  assert.match(JSON.parse(fetch.mock.calls[0].arguments[1].body).messages[0].content, /สมมติฐาน/);
  fetch.mock.restore();
  mock(t, { branches: branches.slice(0, 1) });
  assert.equal(await simulate(pair, "จำนวนฟอร์ม", "mock"), undefined);
  assert.equal(await simulate(pair, "จำนวนฟอร์ม"), undefined);
});
