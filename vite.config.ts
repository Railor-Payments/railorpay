import { readFileSync } from "node:fs";
import { publishGuides } from "./client/src/lib/guideIndex";
import { defineConfig, type UserConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";
import { disableSesLockdown } from "./vite.disable-ses-lockdown";

// Load Replit plugins conditionally (synchronously - plugins are optional)
let replitPlugins: any[] = [];
if (process.env.NODE_ENV !== "production" && process.env.REPL_ID !== undefined) {
  try {
    // Use dynamic import but handle it synchronously for config
    // In practice, Replit plugins are available at build time
    replitPlugins = [];
  } catch (e) {
    // Silently fail if plugins aren't available
  }
}

export default defineConfig({
  plugins: [
    disableSesLockdown(), // MUST be first to intercept SES/lockdown imports
    react(),
    {
      name: "railor-pay-documentation",
      generateBundle() {
        const source = readFileSync(path.resolve(import.meta.dirname, "client/src/lib/pay-guides.md"), "utf8");
        for (const [fileName, content] of Object.entries(publishGuides(source))) {
          this.emitFile({ type: "asset", fileName, source: content });
        }
      },
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const file = req.url?.slice(1);
          if (file !== "llms.txt" && file !== "llms-full.txt") return next();
          const source = readFileSync(path.resolve(import.meta.dirname, "client/src/lib/pay-guides.md"), "utf8");
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.end(publishGuides(source)[file]);
        });
      },
    },
    runtimeErrorOverlay(),
    ...replitPlugins,
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
      // CRITICAL: Redirect ALL SES/lockdown imports to empty shim
      // This completely prevents SES from loading
      "ses": path.resolve(import.meta.dirname, "client", "src", "shims", "empty.ts"),
      "ses/lockdown": path.resolve(import.meta.dirname, "client", "src", "shims", "empty.ts"),
      "@endo/lockdown": path.resolve(import.meta.dirname, "client", "src", "shims", "empty.ts"),
      "@endo/ses": path.resolve(import.meta.dirname, "client", "src", "shims", "empty.ts"),
      "@endo/init": path.resolve(import.meta.dirname, "client", "src", "shims", "empty.ts"),
      // Block lockdown-install.js specifically
      "lockdown-install": path.resolve(import.meta.dirname, "client", "src", "shims", "empty.ts"),
      "lockdown-install.js": path.resolve(import.meta.dirname, "client", "src", "shims", "empty.ts"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    minify: "esbuild",
    sourcemap: false,
    rollupOptions: {
      output: {
        // DISABLED: Manual chunk splitting causes TDZ errors with wallet libraries
        // The wallet libraries (wagmi, viem, WalletConnect) have complex circular dependencies
        // that Rollup cannot properly resolve when manually split into chunks.
        // Let Rollup handle chunking automatically with default settings.
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames: 'assets/[ext]/[name]-[hash].[ext]',
      },
    },
    chunkSizeWarningLimit: 1000,
    cssCodeSplit: true,
    reportCompressedSize: false,
    commonjsOptions: {
      include: [/node_modules/],
      transformMixedEsModules: true,
    },
  },
  server: {
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
    hmr: {
      overlay: true,
    },
    watch: {
      usePolling: false,
      interval: 100,
    },
  },
  optimizeDeps: {
    include: ["react", "react-dom", "@tanstack/react-query"],
    exclude: ["ses", "@endo/lockdown", "@endo/ses", "@endo/init"], // Exclude SES/lockdown from optimization
    esbuildOptions: {
      target: "esnext",
    },
  },
  define: {
    global: 'globalThis',
  },
  preview: {
    port: 4173,
    strictPort: false,
  },
});
