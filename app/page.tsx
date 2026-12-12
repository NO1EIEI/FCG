import { fetchQuery } from "convex/nextjs";
import { cookies } from "next/headers";
import { api } from "../convex/_generated/api";
import { languageCookie, parseLanguage } from "../lib/i18n";
import { LanguageShell, Setup } from "./language";
import Research from "./workspace";

export const dynamic = "force-dynamic";

const settings =
  "https://dashboard.convex.dev/t/novalistimo/fcg/descriptive-chickadee-17/settings/environment-variables";

export default async function Home() {
  const status = await fetchQuery(api.setup.status, {}).catch(() => null);
  const initial = parseLanguage((await cookies()).get(languageCookie)?.value);
  return (
    <LanguageShell initial={initial}>
      {status?.exaConfigured
        ? <Research aiConfigured={status.openRouterConfigured} />
        : <Setup connected={!!status} settings={settings} />}
    </LanguageShell>
  );
}
