import { cookies } from "next/headers";
import { languageCookie, parseLanguage } from "../../lib/i18n";
import { LanguageShell } from "../language";
import { Results, type EvidenceReport } from "../research";
import { AppShell, StaticSidebar } from "../shell";
import recording from "../recording.json";

// This read-only route never creates a Convex client or calls a research service.
export default async function SavedExample() {
  const initial = parseLanguage((await cookies()).get(languageCookie)?.value);
  const report = recording as EvidenceReport;
  const own = report.own?.domain ?? "tally.so";
  const rival = report.rows[1]?.site.domain ?? "fillout.com";
  return <LanguageShell initial={initial}>
    <AppShell sidebar={<StaticSidebar title={own} rival={rival} />}>
      <header className="run-head"><h1>{own}<span className="versus"> × {rival}</span></h1></header>
      <Results report={report} recorded />
    </AppShell>
  </LanguageShell>;
}
