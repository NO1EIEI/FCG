import { env, query } from "./_generated/server";

export const status = query({
  args: {},
  handler: () => ({
    exaConfigured: Boolean(env.EXA_API_KEY?.trim()),
    openRouterConfigured: Boolean(env.OPENROUTER_API_KEY?.trim()),
  }),
});
