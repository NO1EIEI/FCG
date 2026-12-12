import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createElement as h } from "react";
import saved from "../app/recording.json" with { type: "json" };

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:3100" });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
const { render, cleanup, fireEvent, act } = await import("@testing-library/react");
const { ConvexProvider } = await import("convex/react");
const { Run, Sidebar } = await import("../app/workspace.tsx");
const { Results } = await import("../app/research.tsx");
const { LanguageShell } = await import("../app/language.tsx");
const { copy } = await import("../lib/i18n.ts");
const { notice } = await import("../lib/notices.ts");

const reviewRun = (extra = {}) => ({
  _id: "sample", input: saved.own.url, own: saved.own, website: true, stage: "review",
  events: [], rows: [], searches: 0, contents: 1, focus: "",
  profile: { value: "Online forms", customers: "", revenue: "", activities: "", costs: "", channels: "", partners: "" },
  ...extra,
});

test("review: answer starter options, type a reply, and confirm the example pair in one mutation", async t => {
  t.after(cleanup);
  const sent = [];
  const client = { mutation: async (_, args) => { sent.push(args); } };
  const ui = render(h(ConvexProvider, { client }, h(Run, { run: reviewRun(), owner: "sample", ai: false })));
  assert.equal(ui.container.querySelectorAll("textarea").length, 7);
  ui.getByText(copy.th.unknownCount(6));
  assert.equal(ui.getAllByText(copy.th.starterOptions).length, 3);
  assert.equal(ui.queryByText(copy.th.aiOptions), null);
  fireEvent.change(ui.getByLabelText(copy.th.fields.customers), { target: { value: "Workshop sellers" } });
  fireEvent.click(ui.getByRole("radio", { name: new RegExp(copy.th.recurring) }));
  fireEvent.change(ui.getAllByLabelText(copy.th.reply)[2], { target: { value: "LINE OA" } });
  ui.getByText(copy.th.unknownCount(3));
  fireEvent.click(ui.getByRole("button", { name: copy.th.fillout }));
  assert.equal(sent.length, 0);
  assert.equal(ui.getByLabelText(copy.th.claim).value, saved.claimUrl);
  await act(async () => fireEvent.click(ui.getByRole("button", { name: copy.th.confirmPair })));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].profile.customers, "Workshop sellers");
  assert.equal(sent[0].profile.revenue, copy.th.recurring);
  assert.equal(sent[0].profile.channels, "LINE OA");
  assert.equal(sent[0].rival, saved.rows[1].site.url);
});

test("review: AI options are labelled as hypotheses and fill the profile only when chosen", async t => {
  t.after(cleanup);
  const sent = [];
  const client = { mutation: async (_, args) => { sent.push(args); } };
  const questions = [{ field: "customers", question: "Who pays for the forms?", options: [
    { label: "Course creators", detail: "Sell one-off workshops" },
    { label: "Membership studios", detail: "Bill members monthly" },
  ] }];
  const run = reviewRun({ questions, focus: "Fees" });
  const ui = render(h(ConvexProvider, { client }, h(Run, { run, owner: "sample", ai: false })));
  ui.getByText(copy.th.aiOptions);
  assert.equal(ui.queryByText(copy.th.starterOptions), null);
  assert.equal(ui.getByLabelText(copy.th.fields.customers).value, "");
  fireEvent.click(ui.getByRole("radio", { name: /Membership studios/ }));
  assert.equal(ui.getByLabelText(copy.th.fields.customers).value, "Membership studios");
  await act(async () => fireEvent.click(ui.getByRole("button", { name: copy.th.confirmSearch })));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].profile.customers, "Membership studios");
  assert.equal(sent[0].rival, "");
});

test("sidebar: groups saved research by day, filters it, and opens the chosen report", t => {
  t.after(cleanup);
  const opened = [];
  const now = Date.now();
  const history = [
    { _id: "a", _creationTime: now, stage: "done", website: true, focus: "Fees", revision: 1, superseded: false, title: "tally.so", rival: "fillout.com", verdict: "conflicting" },
    { _id: "b", _creationTime: now - 3 * 86400000, stage: "review", website: false, focus: "", revision: 1, superseded: false, title: "Workshop booking", rival: undefined, verdict: undefined },
  ];
  const ui = render(h(Sidebar, { history, current: "a", open: id => opened.push(id) }));
  ui.getByRole("heading", { name: copy.th.today });
  ui.getByRole("heading", { name: copy.th.earlier });
  assert.equal(ui.getByRole("button", { name: /tally\.so/ }).getAttribute("aria-current"), "page");
  ui.getByText(copy.th.versus("fillout.com"));
  fireEvent.change(ui.getByLabelText(copy.th.searchHistory), { target: { value: "workshop" } });
  assert.equal(ui.queryByRole("button", { name: /tally\.so/ }), null);
  fireEvent.click(ui.getByRole("button", { name: /Workshop booking/ }));
  fireEvent.click(ui.getByRole("button", { name: copy.th.newRun }));
  assert.deepEqual(opened, ["b", null]);
});

test("sidebar: explains where history comes from when the browser has none", t => {
  t.after(cleanup);
  const ui = render(h(Sidebar, { history: [], current: null, open: () => {} }));
  ui.getByText(copy.th.noHistory);
  assert.equal(ui.queryByLabelText(copy.th.searchHistory), null);
});

for (const lang of ["th", "en"]) {
  test(`recorded pitch walkthrough (${lang}): provenance → disputed claim → two decisions → source`, t => {
    t.after(cleanup);
    const network = t.mock.method(globalThis, "fetch", () => { throw new Error("Replay must not fetch"); });
    const ui = render(h(LanguageShell, { initial: lang }, h(Results, { report: saved, recorded: true })));
    const text = copy[lang];
    ui.getByText(text.replay);
    assert.ok(ui.container.querySelector('[data-status="conflicting"]'));
    const marks = [...ui.container.querySelectorAll("mark")].map(mark => mark.textContent);
    const allSources = saved.rows.flatMap(r => [r.site, r.price, ...r.docs, ...r.threads]).filter(Boolean);
    for (const ref of saved.analysis.references) {
      assert.ok(allSources.some(s => s.url === ref.url && s.excerpt.includes(ref.quote)));
      assert.ok([...ui.container.querySelectorAll("a")].some(link => link.href === ref.url));
      assert.ok(marks.includes(ref.quote));
    }
    ui.getAllByText(text.authority.claim);
    ui.getAllByText(text.foundBy.user);
    ui.getAllByText(text.verified);
    ui.getByText(text.noMetrics);
    const prose = lang === saved.language ? saved.analysis : saved.analysis.translation;
    assert.equal(prose.language ?? saved.language, lang);
    assert.equal(ui.getByRole("status").textContent, prose.oneTime);
    fireEvent.click(ui.getByRole("button", { name: text.recurring }));
    assert.equal(ui.getByRole("status").textContent, prose.recurring);
    assert.notEqual(prose.oneTime, prose.recurring);
    fireEvent.click(ui.getByRole("button", { name: text.oneTime }));
    assert.equal(ui.getByRole("status").textContent, prose.oneTime);
    const written = [".finding", ".recommendation", ".reasons dd"].flatMap(selector => [...ui.container.querySelectorAll(selector)]);
    assert.ok(written.every(node => node.lang === lang));
    if (lang === "en") {
      ui.getByText(text.translated);
      assert.ok(written.every(node => !/[\u0E00-\u0E7F]/.test(node.textContent)));
    } else assert.equal(ui.queryByText(text.translated), null);
    fireEvent.click(ui.getByRole("button", { name: /fillout\.com/i }));
    ui.getByRole("heading", { name: `${text.about} fillout.com` });
    ui.getAllByText(text.foundBy.exa);
    assert.equal(network.mock.callCount(), 0);
  });
}

test("a report without a translation says so instead of passing the original off as English", t => {
  t.after(cleanup);
  const { translation: _, ...analysis } = saved.analysis;
  const ui = render(h(LanguageShell, { initial: "en" }, h(Results, { report: { ...saved, analysis } })));
  ui.getByText(copy.en.original);
  assert.equal(ui.queryByText(copy.en.translated), null);
  assert.equal(ui.container.querySelector(".finding").lang, "th");
});

test("review: AI questions follow the interface language and flag a question that exists in one language only", t => {
  t.after(cleanup);
  const options = lang => [1, 2].map(n => ({ label: `${lang} option ${n}`, detail: `${lang} detail ${n}` }));
  const thai = [{ label: "ร้านค้าออนไลน์", detail: "เน้นการขายครั้งเดียว" }, { label: "สตูดิโอสมาชิก", detail: "เน้นรายเดือน" }];
  const questions = [
    { field: "customers", question: "ใครเป็นคนจ่ายเงิน", options: thai, th: { question: "ใครเป็นคนจ่ายเงิน", options: thai },
      en: { question: "Who pays for the forms?", options: options("English") } },
    { field: "revenue", question: "คุณเก็บเงินแบบไหน", options: thai },
  ];
  const client = { mutation: async () => {} };
  const ui = render(h(LanguageShell, { initial: "en" },
    h(ConvexProvider, { client }, h(Run, { run: reviewRun({ questions, focus: "Fees" }), owner: "sample", ai: false }))));
  ui.getByText("Who pays for the forms?");
  ui.getByRole("radio", { name: /English option 1/ });
  assert.equal(ui.queryByText("ใครเป็นคนจ่ายเงิน"), null);
  assert.equal(ui.getByText("คุณเก็บเงินแบบไหน").lang, "th");
  assert.equal(ui.getAllByText(copy.en.questionOriginal).length, 1);
});

test("choose: equal cards explain each competitor from its own page in the interface language", async t => {
  t.after(cleanup);
  const sent = [];
  const client = { mutation: async (_, args) => { sent.push(args); } };
  const candidates = [
    { url: "https://www.jotform.com/", domain: "jotform.com", title: "Jotform", image: null, date: null, matches: ["forms"],
      excerpt: "Jotform is an online form builder for teams.",
      brief: { th: "Jotform เป็นเครื่องมือสร้างแบบฟอร์มออนไลน์สำหรับทีม", en: "Jotform is an online form builder for teams.",
        what: "an online form builder", audience: "", pricing: "" } },
    { url: "https://www.typeform.com/", domain: "typeform.com", title: "Typeform", image: null, date: null, matches: [],
      excerpt: "| Product | Forms | Surveys |\n| --- | --- | --- |\nTypeform makes people-friendly forms and surveys for growing brands. [Pricing](https://www.typeform.com/pricing)" },
  ];
  for (const lang of ["en", "th"]) {
    const text = copy[lang];
    const ui = render(h(LanguageShell, { initial: lang }, h(ConvexProvider, { client },
      h(Run, { run: reviewRun({ stage: "choose", candidates, focus: "Fees" }), owner: "sample", ai: false }))));
    const grid = ui.container.querySelector(".candidates");
    assert.equal(grid.dataset.count, "2");
    assert.ok([...grid.children].every(card => card.children.length === 6));
    ui.getByText(candidates[0].brief[lang]);
    assert.equal(ui.queryByText(candidates[0].brief[lang === "en" ? "th" : "en"]), null);
    ui.getByText(text.exaSummary);
    ui.getByText(text.pageExcerpt);
    const fallback = grid.children[1].querySelector(".candidate-summary q").textContent;
    assert.equal(fallback, "Typeform makes people-friendly forms and surveys for growing brands.");
    assert.equal(ui.getAllByText(text.notStated).length, 5);
    assert.equal(ui.getByText("an online form builder").tagName, "Q");
    cleanup();
  }
  const ui = render(h(ConvexProvider, { client }, h(Run, { run: reviewRun({ stage: "choose", candidates, focus: "Fees" }), owner: "sample", ai: false })));
  await act(async () => fireEvent.click(ui.getByRole("button", { name: `${copy.th.select} typeform.com` })));
  assert.equal(sent.at(-1).rival, candidates[1].url);
});

test("show actual partial results without a fabricated conclusion", t => {
  t.after(cleanup);
  const report = { ...saved, analysis: { available: false, reason: "Analysis unavailable" } };
  const ui = render(h(Results, { report }));
  ui.getByText("Analysis unavailable");
  ui.getByText(copy.th.partial);
  assert.equal(ui.queryByRole("button", { name: copy.th.recurring }), null);
  assert.equal(ui.queryByRole("status"), null);
  assert.equal(ui.queryByRole("button", { name: copy.th.simulate }), null);
  assert.ok(ui.container.querySelector(`a[href="${report.claimUrl}"]`));
});

test("partial: the side with evidence comes first, and hypotheses stay labelled apart from findings", async t => {
  t.after(cleanup);
  const [own, rival] = saved.rows;
  const references = saved.analysis.references.filter(ref => ref.domain === rival.site.domain);
  assert.ok(references.length > 0);
  const empty = { ...own, site: { ...own.site, excerpt: "" }, price: undefined, docs: [], threads: [] };
  const analysis = { available: false, reason: "ยืนยันข้อความอ้างอิงได้เพียงฝั่งเดียว จึงยังไม่สรุปเปรียบเทียบ", references };
  const report = { ...saved, focus: "ค่าธรรมเนียม", rows: [empty, rival], analysis };
  const calls = { simulate: 0, urls: [] };
  const followUp = { busy: false, simulate: async () => { calls.simulate++; return true; }, reanalyze: async urls => { calls.urls.push(urls); } };
  const text = copy.en;
  const view = report => h(LanguageShell, { initial: "en" }, h(Results, { report, followUp }));
  const ui = render(view(report));
  ui.getByText(text.partial);
  ui.getByText(notice(analysis.reason, "en"));
  const found = ui.container.querySelector(".partial-finding").textContent;
  assert.ok(found.indexOf(rival.site.domain) < found.indexOf(text.itemsFrom(0, own.site.domain)));
  assert.equal(ui.getByRole("button", { name: new RegExp(rival.site.domain) }).getAttribute("aria-pressed"), "true");
  ui.getByRole("heading", { name: text.oneSide });
  const marks = [...ui.container.querySelectorAll("mark")].map(mark => mark.textContent);
  assert.ok(references.every(ref => marks.includes(ref.quote)));
  assert.equal(ui.queryByRole("button", { name: text.recurring }), null);
  ui.getByText(text.hypothesisLabel);
  ui.getByText(text.need.pricing(own.site.domain));
  ui.getByText(text.need.site(own.site.domain));
  await act(async () => fireEvent.click(ui.getByRole("button", { name: text.simulate })));
  assert.equal(calls.simulate, 1);
  fireEvent.change(ui.getByLabelText(text.links), { target: { value: `https://${own.site.domain}/pricing\n https://${rival.site.domain}/help ` } });
  await act(async () => fireEvent.click(ui.getByRole("button", { name: text.reanalyze })));
  assert.deepEqual(calls.urls, [[`https://${own.site.domain}/pricing`, `https://${rival.site.domain}/help`]]);

  const branch = (lang, n) => ({ condition: `${lang} condition ${n}`, action: `${lang} action ${n}`, test: `${lang} test ${n}` });
  const hypothesis = { th: [branch("th", 1), branch("th", 2)], en: [branch("en", 1), branch("en", 2)] };
  ui.rerender(view({ ...report, analysis: { ...analysis, hypothesis } }));
  const condition = ui.getByText("en condition 1");
  assert.ok(condition.closest(".hypothesis"));
  assert.equal(condition.closest(".summary"), null);
  ui.getByText("en test 2");
  assert.equal(ui.queryByText("th condition 1"), null);
  assert.equal(ui.queryByRole("button", { name: text.simulate }), null);
});

test("run: finished steps reopen read-only, and the run line has no internal counters", async t => {
  t.after(cleanup);
  const client = { mutation: async () => {} };
  const candidates = [
    { url: "https://www.jotform.com/", domain: "jotform.com", title: "Jotform", image: "https://www.jotform.com/og.png", date: null, matches: [],
      excerpt: "Jotform is an online form builder for teams.", secure: true },
    { url: "https://fillout.com/", domain: "fillout.com", title: "Fillout", image: null, date: null, matches: [], excerpt: "Fillout builds forms." },
  ];
  const questions = [{ field: "customers", question: "Who pays?", options: [{ label: "Course creators", detail: "" }, { label: "Studios", detail: "" }] }];
  const run = reviewRun({
    stage: "partial", candidates, questions, focus: copy.th.angles[0], rival: "https://fillout.com/", revision: 1, searches: 4, contents: 6, answers: 2,
    profile: { ...reviewRun().profile, customers: "Course creators" }, analysis: { available: false, reason: "Analysis unavailable" },
  });
  const text = copy.en;
  const ui = render(h(LanguageShell, { initial: "en" }, h(ConvexProvider, { client }, h(Run, { run, owner: "sample", ai: false }))));
  const meta = ui.container.querySelector(".run-meta").textContent;
  assert.ok(meta.includes(text.angles[0]));
  assert.ok(!/v1|Exa|\d+\s*\/\s*\d+/.test(meta));
  fireEvent.click(ui.getByRole("button", { name: text.steps[2] }));
  ui.getByRole("heading", { name: text.lookBack(text.steps[2]) });
  const chosen = ui.container.querySelector(".candidate[data-chosen]");
  assert.equal(chosen.querySelector("h3").textContent, "fillout.com");
  ui.getByText(text.chosen);
  ui.getByText(text.secure);
  assert.equal(ui.queryByRole("button", { name: new RegExp(text.select) }), null);
  assert.equal(ui.container.querySelector(".candidate img[src$='og.png']").getAttribute("referrerpolicy"), "no-referrer");
  fireEvent.click(ui.getByRole("button", { name: text.steps[1] }));
  const picked = [...ui.container.querySelectorAll(".past-question li[data-picked]")].map(li => li.textContent);
  assert.deepEqual(picked, ["Course creators"]);
  fireEvent.click(ui.getByRole("button", { name: text.backTo }));
  assert.equal(ui.container.querySelector(".look-back"), null);
  assert.equal(ui.queryByRole("button", { name: text.steps[3] }), null);
});
