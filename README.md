# FCG — evidence-first competitor research

FCG checks what competitors claim against their own documentation, pricing pages and public user discussion, before a team commits to building or changing anything. Every conclusion links to a verbatim quote from a stored source. When the evidence doesn't hold up, FCG says so instead of guessing.

> **ภาษาไทย:** FCG ช่วยผู้ก่อตั้งตรวจคำกล่าวอ้างของคู่แข่งจากเอกสารต้นทาง หน้าราคา และกระทู้ผู้ใช้จริง ก่อนตัดสินใจสร้างฟีเจอร์หรือปรับราคา ทุกข้อสรุปมีข้อความอ้างอิงตรงตัวพร้อมลิงก์ต้นฉบับ ถ้ายืนยันไม่ได้จะบอกตรง ๆ และแยกสิ่งที่เป็นสมมติฐานออกจากข้อเท็จจริงเสมอ ใช้งานได้ทั้งภาษาไทยและอังกฤษ

- **Live app:** https://fcg-sigma.vercel.app
- **Recorded run (Tally vs Fillout):** https://fcg-sigma.vercel.app/demo. This page replays a saved report and makes no API calls.

Built for the Grok Bot Hackathon Chiang Mai, December 2026.

## How it works

1. **Profile your business.** Paste your website or describe your business in a sentence. FCG reads the page and drafts a profile (value, customers, revenue, channels and so on). Follow-up questions cover only the missing details. AI-suggested answers are labelled as hypotheses and fill a field only when you pick them. Nothing is researched until you confirm the profile.
2. **Pick one competitor.** FCG suggests up to three competitors. Only sites whose homepage answers over valid HTTPS are suggested. Each card shows the site's image and verbatim excerpts covering what it is, who it's for and how it charges. You can also enter a competitor yourself, optionally with a page where they mention you.
3. **Collect evidence from both sides.** FCG reads each side's website, documentation, pricing page and community threads. Forums are picked by locale: Pantip and Reddit for Thai businesses, Reddit and Hacker News otherwise. It also searches for counter-evidence to its own recommendation.
4. **Get a checkable verdict.** The report has a short finding (supported, conflicting or uncertain) with numbered quotes that link to their sources. It also gives a counterargument, a cheap test, a rule for when to stop, and separate advice for one-off and subscription sales.

## Evidence rules

- **Quotes must match the stored source.** Matching ignores differences in typography, markdown, case and spacing, or accepts at least 70% word overlap. FCG always shows the source's own wording, never the model's. Quotes are never translated.
- **Every number in the analysis must appear in a source.**
- **Your own input is labelled as yours** and never counts as independent evidence.
- **One-sided evidence gives a partial summary.** If quotes verify for only one side, FCG shows that side's evidence first instead of a conclusion.
- **Hypothesis mode is always labelled in orange** as "Hypothesis (no confirming evidence yet)". It simulates what-if options with low-cost tests and lists exactly which pages are still missing, and on which side. You can paste up to three links from either business and analyse again.
- **No invented metrics.** FCG never shows market sizes, traffic, sentiment scores or forecasts.

## Interface

- Thai first, with a complete English version. Translated reports are labelled as AI translations, and quotes stay in their original language.
- Colours mark the kind of source: blue for official sites, violet for community, rose for competitor claims, green for verified quotes and orange for hypotheses.
- Click a finished step in the step bar to look back at earlier answers and the competitor you chose.
- Light or dark theme follows your system setting. The app works fully from the keyboard and respects reduced-motion settings.
- There are no accounts. Research history is tied to a session token stored in your browser.

## Stack

| Part | Used for |
| --- | --- |
| [Next.js 16](https://nextjs.org) and React 19 | Web app (App Router, Turbopack) |
| [Convex](https://convex.dev) | Database, background research jobs, live progress, rate limiting |
| [Exa](https://exa.ai) | Search, page contents and Exa Answer |
| [OpenRouter](https://openrouter.ai) | `meta/muse-ember-1.1:free` at maximum reasoning effort, for profiles, questions, analysis and translation |
| zod, tldts, lucide-react | Output validation, domain parsing, icons |

Without an OpenRouter key, the verdict falls back to Exa Answer constrained by FCG's evidence rules.

## Project layout

```text
app/                 UI: research flow (workspace.tsx), report (research.tsx), recorded run (demo/)
components/          Source cards and brand mark
convex/schema.ts     Data model
convex/runs.ts       Mutations, access checks, rate limits
convex/research.ts   Background pipeline: read, discover, collect evidence, analyse
convex/analysis.ts   Model calls and grounding checks (citation guard, hypotheses)
lib/                 Evidence parsing, HTTPS check, Thai/English copy, notices
tests/               Offline tests and one optional live run
```

## Run locally

You need Node 26, a Convex account and an Exa API key. An OpenRouter key is optional.

```bash
npm ci
npx convex dev --once                     # creates .env.local with your Convex deployment
npx convex env set EXA_API_KEY <key>
npx convex env set OPENROUTER_API_KEY <key>   # optional
npm run dev                               # http://127.0.0.1:3100
```

API keys live only in Convex, never in the browser bundle, `.env.local` or this repository.

| Command | What it does |
| --- | --- |
| `npm test` | Offline tests, including both languages, with no API calls |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build |
| `npm run test:live` | One real run on your Convex dev deployment (uses API credits) |

## Limits and privacy

- Each report uses at most 5 searches and 6 page reads, plus up to 3 pasted links.
- Runs are rate-limited per deployment.
- What you enter is saved in Convex and sent to Exa and OpenRouter for analysis. Don't enter confidential information.

## Demo script

- [PITCH-3MIN.md](PITCH-3MIN.md): a 3-minute pitch on the architecture and how Exa, Convex and AI work together, in English with a Thai translation.
- [PITCH.md](PITCH.md): the 4-minute stage demo, in Thai.
