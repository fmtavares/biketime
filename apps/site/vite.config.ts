// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { nitro } from "nitro/vite";

/** Build na Vercel usa Nitro; fora dela o pacote Lovable não liga o deploy Cloudflare. */
const isVercel = process.env.VERCEL === "1";

/**
 * Configura o Vite/TanStack Start.
 * - Local: o wrapper Lovable segue só com Vite/TanStack, sem plugin de deploy.
 * - Vercel: Nitro com preset vercel e entryFormat node.
 */
export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  plugins: isVercel ? [nitro({ preset: "vercel", vercel: { entryFormat: "node" } })] : [],
});
