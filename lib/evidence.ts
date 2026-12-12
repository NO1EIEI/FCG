import { parse } from "tldts";

export type Page = {
  url: string;
  title?: string;
  highlights?: string[];
  image?: string;
  extras?: { imageLinks?: string[] };
  summary?: string;
  text?: string;
  publishedDate?: string;
};

export function publicPage(raw: string) {
  if (!raw || raw.length > 1500) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const { domain, isIcann, isPrivate } = parse(url.hostname, { allowPrivateDomains: true });
    if (!domain || !(isIcann || isPrivate) || url.username || url.password || url.port) return null;
    url.search = "";
    url.hash = "";
    return { url: url.href, domain };
  } catch {
    return null;
  }
}

export function source(page: Page) {
  if (!/^https?:\/\//i.test(page.url)) return null;
  const site = publicPage(page.url);
  if (!site) return null;
  const image = [page.image, ...page.extras?.imageLinks ?? []]
    .find(url => url?.startsWith("https://") && publicPage(url)) ?? null;
  return {
    ...site,
    url: page.url,
    title: page.title?.trim().slice(0, 180) || site.domain,
    excerpt: (page.highlights ?? []).join(" … ").replace(/\s+/g, " ").trim().slice(0, 550),
    image,
    date: page.publishedDate?.slice(0, 10) ?? null,
  };
}

export type Source = NonNullable<ReturnType<typeof source>>;

export function competitors(pages: Page[], own: string, focus = "", limit = 3) {
  const seen = new Set([own, "reddit.com", "ycombinator.com", "linkedin.com",
    "facebook.com", "g2.com", "capterra.com", "alternativeto.net", "youtube.com"]);
  const terms = [...new Set([...new Intl.Segmenter("th", { granularity: "word" }).segment(focus.toLowerCase())]
    .filter(part => part.isWordLike && part.segment.length >= 3).map(part => part.segment))]
    .filter(word => !["for", "the", "and", "with"].includes(word));
  const sites: (Source & { matches: string[] })[] = [];
  for (const page of pages) {
    const site = source(page);
    if (!site || seen.has(site.domain)) continue;
    if (/\b(?:top|best)\s+\d+|alternatives to|(?:software|company) directory|รวม\s*\d+/i.test(site.title)) continue;
    seen.add(site.domain);
    const text = `${site.title} ${site.excerpt}`.toLowerCase();
    sites.push({ ...site, matches: terms.filter(word => text.includes(word)).slice(0, 8) });
  }
  return sites.sort((a,b) => b.matches.length - a.matches.length).slice(0, limit);
}

const amount = /(?:[$€£฿₹¥]|USD|THB|EUR|GBP)\s*\d+(?:[,.]\d+)*|\d+(?:[,.]\d+)*\s*(?:บาท|USD|THB|EUR|GBP|€|฿)/gi;

function quotedPrice(parts: string[]) {
  for (const part of parts) {
    const quote = part.replace(/\s+/g, " ").trim();
    for (const match of quote.matchAll(amount)) {
      const before = quote.slice(0, match.index);
      const after = quote.slice(match.index + match[0].length);
      if (/(?:\bsave|\bsaving[s]?|\bdiscount|\bwas|ประหยัด|ลด|จาก)(?:\s+up to)?\s*$/i.test(before)
          || /^\s*(?:off\b|discount\b|savings?\b)/i.test(after)) continue;
      const start = Math.max(0, match.index - 75);
      return { amount: match[0], excerpt: quote.slice(start, start + 300) };
    }
  }
}

export function pricing(pages: Page[], domain: string) {
  const options = pages.flatMap(page => {
    const item = source(page);
    if (!item || item.domain !== domain) return [];
    const path = new URL(item.url).pathname;
    const pricePage = /\/(?:pric(?:es?|ing)|plans?|packages?|rates)(?:[./-]|$)/i.test(path);
    if (!pricePage && !/pricing|plans|ราคา|แพ็กเกจ/i.test(item.title)) return [];
    const quote = quotedPrice(page.highlights ?? []);
    return [{ ...item, excerpt: quote?.excerpt ?? item.excerpt.slice(0, 250),
      amount: quote?.amount ?? null, rank: Number(pricePage) + Number(!!quote) * 2 }];
  });
  return options.sort((a, b) => b.rank - a.rank)[0] ?? null;
}

// Every domain here must have a thread rule in discussions().
export function communities(site: { domain: string; title?: string; excerpt?: string }) {
  const thai = /\.th$/i.test(site.domain) || /[\u0E00-\u0E7F]/.test(`${site.title ?? ""} ${site.excerpt ?? ""}`);
  return thai
    ? { local: "th" as const, domains: ["pantip.com", "reddit.com"] }
    : { local: "global" as const, domains: ["reddit.com", "news.ycombinator.com"] };
}

export function discussions(pages: Page[], domain: string) {
  const brand = domain.split(".")[0];
  const seen = new Set<string>();
  const named = new RegExp(`(?:^|[^a-z0-9])${brand.replaceAll("-", "[ -]?")}(?![a-z0-9])`, "i");
  return pages.flatMap(page => {
    const item = source(page);
    if (!item || !item.excerpt) return [];
    const url = new URL(item.url);
    const thread = (item.domain === "reddit.com" && url.pathname.includes("/comments/"))
      || (url.hostname === "news.ycombinator.com" && url.pathname === "/item")
      || (item.domain === "pantip.com" && url.pathname.includes("/topic/"));
    if (!thread || seen.has(item.url) || !named.test(`${item.title} ${item.excerpt}`)) return [];
    seen.add(item.url);
    return [item];
  }).slice(0, 2);
}
