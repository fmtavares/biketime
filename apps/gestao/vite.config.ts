import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { nitro } from "nitro/vite";

const isVercel = process.env.VERCEL === "1";

/**
 * Configura o Vite/TanStack Start da gestão.
 * - Local: o wrapper Lovable segue só com Vite/TanStack, sem plugin de deploy.
 * - Vercel: Nitro com preset vercel e entryFormat node.
 */
export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  plugins: isVercel ? [nitro({ preset: "vercel", vercel: { entryFormat: "node" } })] : [],
});
