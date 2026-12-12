import { build as esbuild } from "esbuild";
import { build as viteBuild } from "vite";
import { rm, readFile } from "fs/promises";
import { config } from "dotenv";
import { resolve } from "path";

// Load environment variables before build
config({ path: resolve(process.cwd(), ".env") });

// Validate required VITE_ env variables at build time
// These MUST be available when building, or the frontend will use fallback values
const requiredViteEnvVars = [
  "VITE_MERCHANT_BADGE_ADDRESS",
  "VITE_ARC_CHAIN_ID",
  "VITE_ARC_RPC_URL",
  "VITE_ARC_EXPLORER_URL",
];

const missingVars = requiredViteEnvVars.filter(v => !process.env[v]);
if (missingVars.length > 0) {
  console.warn("\n⚠️  Warning: Missing VITE_ environment variables:");
  missingVars.forEach(v => console.warn(`   - ${v}`));
  console.warn("   These must be set at BUILD TIME to be embedded in the frontend bundle.");
  console.warn("   The frontend will use fallback values which may cause features to fail.\n");
}

// server deps to bundle to reduce openat(2) syscalls
// which helps cold start times
const allowlist = [
  "@google/generative-ai",
  "@vercel/blob",
  "axios",
  "connect-pg-simple",
  "cors",
  "date-fns",
  "drizzle-orm",
  "drizzle-zod",
  "express",
  "express-rate-limit",
  "express-session",
  "jsonwebtoken",
  "memorystore",
  "multer",
  "nanoid",
  "nodemailer",
  "openai",
  "passport",
  "passport-local",
  "pg",
  "stripe",
  "uuid",
  "ws",
  "xlsx",
  "zod",
  "zod-validation-error",
];

async function buildAll() {
  await rm("dist", { recursive: true, force: true });

  console.log("building client...");
  await viteBuild();

  console.log("building server...");
  const pkg = JSON.parse(await readFile("package.json", "utf-8"));
  const allDeps = [
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.devDependencies || {}),
  ];
  const externals = allDeps.filter((dep) => !allowlist.includes(dep));

  // The Vercel Express builder runs npm run build and serves dist/index.cjs.
  // Only standalone deployments should start a listening server.
  const serverless = process.env.VERCEL === "1";
  await esbuild({
    entryPoints: [serverless ? "server/vercel.ts" : "server/index.ts"],
    footer: serverless ? { js: "module.exports = module.exports.default;" } : undefined,
    platform: "node",
    bundle: true,
    format: "cjs",
    outfile: "dist/index.cjs",
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    minify: true,
    external: externals,
    logLevel: "info",
  });
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
