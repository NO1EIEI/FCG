import test from "node:test";
import assert from "node:assert/strict";
import { communities, competitors, discussions, pricing, publicPage } from "../lib/evidence.ts";
import { secureSite } from "../lib/https.ts";

function page(url, excerpt, title = "Pricing") {
  return { url, title, highlights: [excerpt] };
}

test("use an actual price, not savings, in English and Thai", () => {
  for (const [text, expected] of [
    ["Save $40 today. Standard $19 per seat per month.", "$19"],
    ["ลด 500 บาท เหลือ 299 บาทต่อเดือน", "299 บาท"],
    ["Save $100", null],
    ["$10 off, then $25/mo", "$25"],
  ]) assert.equal(pricing([page("https://a.com/pricing", text)], "a.com").amount, expected);
});

test("prefer a same-domain priced result over an empty pricing page", () => {
  const pages = [
    page("https://b.com/pricing", "$3"),
    page("https://a.com/pricing", "Contact sales"),
    page("https://a.com/subscribe", "Standard $9 per seat"),
  ];
  assert.equal(pricing(pages, "a.com").amount, "$9");
});

test("short brand names must not match inside unrelated words", () => {
  const thread = "https://news.ycombinator.com/item?id=5";
  const pages = [page(thread, "Locally hosted", "Free")];
  assert.equal(discussions(pages, "cal.com").length, 0);
  const actual = page(thread, "We switched from Cal.com");
  assert.deepEqual(discussions([...pages, actual, actual], "cal.com").map(x => x.url), [thread]);
});

test("rank by target overlap before limiting to three domains", () => {
  const pages = ["a", "b", "c", "d"].map(x => page(`https://${x}.com`, x === "d" ? "Scheduling for small teams" : "Generic software"));
  assert.equal(competitors(pages, "example.com", "scheduling small teams")[0].domain, "d.com");
});

test("competitors keep three by default and more when asked", () => {
  const pages = ["a", "b", "c", "d", "e", "f"].map(x => page(`https://${x}.com`, "Generic software"));
  assert.equal(competitors(pages, "example.com").length, 3);
  assert.equal(competitors(pages, "example.com", "", 5).length, 5);
});

test("Thai domains or Thai page text choose Thai communities", () => {
  const thai = ["pantip.com", "reddit.com"];
  assert.deepEqual(communities({ domain: "shop.co.th" }), { local: "th", domains: thai });
  assert.deepEqual(communities({ domain: "school.ac.th", title: "School" }).domains, thai);
  assert.deepEqual(communities({ domain: "example.com", title: "ร้านค้าออนไลน์" }).domains, thai);
  assert.deepEqual(communities({ domain: "example.com", title: "Queue", excerpt: "จองคิวออนไลน์" }).domains, thai);
  assert.deepEqual(communities({ domain: "example.com", title: "Forms", excerpt: "Build forms" }),
    { local: "global", domains: ["reddit.com", "news.ycombinator.com"] });
});

test("every community domain has a recognised thread URL", () => {
  const threads = {
    "reddit.com": "https://www.reddit.com/r/forms/comments/1/acme/",
    "news.ycombinator.com": "https://news.ycombinator.com/item?id=1",
    "pantip.com": "https://pantip.com/topic/1",
  };
  for (const site of [{ domain: "a.co.th" }, { domain: "a.com" }]) {
    for (const domain of communities(site).domains) {
      assert.equal(discussions([page(threads[domain], "We moved off Acme")], "acme.com").length, 1, domain);
    }
  }
});

test("HTTPS probe passes only when the site answers and stays on https", async t => {
  const network = t.mock.method(globalThis, "fetch", async () => ({ url: "https://www.a.com/" }));
  assert.equal(await secureSite("a.com"), true);
  assert.equal(network.mock.calls[0].arguments[0], "https://a.com/");
  assert.equal(network.mock.calls[0].arguments[1].method, "HEAD");
  network.mock.mockImplementation(async () => ({ url: "http://a.com/" }));
  assert.equal(await secureSite("a.com"), false);
  network.mock.mockImplementation(async () => ({ url: "" }));
  assert.equal(await secureSite("a.com"), true);
  network.mock.mockImplementation(async () => { throw new TypeError("fetch failed"); });
  assert.equal(await secureSite("a.com"), false);
  assert.deepEqual(network.mock.calls.slice(-2).map(call => call.arguments[1].method), ["HEAD", "GET"]);
  network.mock.mockImplementation(async (url, init) => {
    if (init.method === "HEAD") throw new TypeError("fetch failed");
    return { url: "https://a.com/" };
  });
  assert.equal(await secureSite("a.com"), true);
});

test("HTTPS probe gives up at the timeout without retrying", async t => {
  const network = t.mock.method(globalThis, "fetch", (url, init) => new Promise((resolve, reject) =>
    init.signal.addEventListener("abort", () => reject(init.signal.reason))));
  assert.equal(await secureSite("slow.com", 5), false);
  assert.equal(network.mock.callCount(), 1);
});

test("reject credentials and local hosts; keep multi-part domains", () => {
  assert.equal(publicPage("https://user@example.com"), null);
  assert.equal(publicPage("localhost"), null);
  assert.equal(publicPage("127.0.0.1"), null);
  assert.equal(publicPage("ftp://example.com"), null);
  assert.equal(publicPage("shop.example.co.th/pricing?x=1").domain, "example.co.th");
});
