import { defineApp } from "convex/server";
import { v } from "convex/values";
import limiter from "@convex-dev/rate-limiter/convex.config.js";

const app = defineApp({
  env: {
    EXA_API_KEY: v.optional(v.string()),
    OPENROUTER_API_KEY: v.optional(v.string()),
  },
});

app.use(limiter);
export default app;
