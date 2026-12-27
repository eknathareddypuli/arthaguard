import type { NextConfig } from "next";

/** Next is used for local development. scripts/make-single.mjs builds the published file. */
const config: NextConfig = { output: "export" };
export default config;
