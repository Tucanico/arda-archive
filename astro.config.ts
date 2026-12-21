import { defineConfig } from "astro/config";

// src/ is the data code that the validator and tests run under plain Node, so the site lives in site/.
export default defineConfig({
  srcDir: "./site",
});
