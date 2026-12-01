import type { NextConfig } from "next";
const config: NextConfig = {
  // Shared schemas and the request client come from sledge-backend as TypeScript source.
  transpilePackages: ["@vertigo/consumer-contracts"],
};
export default config;
