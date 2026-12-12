import "dotenv/config";
// Load environment variables first, before any other imports
import { config } from "dotenv";
import { resolve } from "path";

// Determine the project root using the working directory so the build
// works in both ESM and the bundled CJS output produced for production.
// Relying on import.meta.url breaks once esbuild converts modules to CJS
// (import.meta becomes undefined after bundling).
const projectRoot = process.cwd();

// Load .env from project root
config({ path: resolve(projectRoot, ".env") });

// Verify required environment variables
if (!process.env.DATABASE_URL) {
  console.error("\n❌ ERROR: DATABASE_URL is missing or unreachable. Railor Pay cannot start.\n");
  process.exit(1);
}

if (!process.env.ADMIN_WALLET) {
  console.error("\n❌ ERROR: ADMIN_WALLET is required. Railor Pay cannot start.\n");
  console.error("Set ADMIN_WALLET=0x... in your .env file\n");
  process.exit(1);
}

// Log startup
console.log("🚀 Railor Pay starting in FULL MODE");

import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes.js";
import { serveStatic } from "./static.js";
import { createServer } from "http";
import compression from "compression";

const app = express();
const httpServer = createServer(app);

// Add compression middleware for faster responses
app.use(compression({
  level: 6, // Balance between compression and CPU usage
  threshold: 1024, // Only compress responses larger than 1KB
  filter: (req, res) => {
    // Don't compress if client doesn't support it
    if (req.headers['x-no-compression']) {
      return false;
    }
    // Use compression for JSON responses
    return compression.filter(req, res);
  }
}));

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

// Enhanced API logging middleware (replaces basic logging)
import { apiLogging } from "./middleware/apiLogging.js";
app.use(apiLogging);

(async () => {
  if (!(process.env.HOST === "127.0.0.1" && process.env.LOCAL_PREVIEW === "1")) {
  // Initialize admin user from ADMIN_WALLET env var (required)
  try {
    const { initializeAdminFromWallet } = await import("./admin/init.js");
    await initializeAdminFromWallet();
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error("❌ Admin initialization failed:", errorMessage);
    console.error("   Railor Pay requires ADMIN_WALLET to be set and database to be accessible.");
    process.exit(1);
  }
  
  // Initialize platform fee system (ensure global 0.5% fee rule exists)
  try {
    const { initializePlatformFeeSystem } = await import("./services/platformFeeService.js");
    await initializePlatformFeeSystem();
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error("⚠️  Platform fee system initialization failed:", errorMessage);
    console.error("   Platform fees may not be collected correctly.");
    // Don't exit - allow server to start but log warning
  }
  
  }
  await registerRoutes(httpServer, app);
  
  // Register admin routes
  const { registerAdminRoutes } = await import("./routes/admin.js");
  registerAdminRoutes(app);

  app.use(async (err: any, _req: Request, res: Response, _next: NextFunction) => {
    // Don't send response if headers already sent
    if (res.headersSent) {
      console.error("Error after headers sent:", err);
      return;
    }

    // Use normalized error handling
    const { normalizeError } = await import("./core/errors.js");
    const normalized = normalizeError(err);
    const status = err.status || err.statusCode || 500;

    console.error(`Error ${status}:`, normalized.message || normalized.error);
    res.status(status).json(normalized);
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite.js");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  
  httpServer.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      log(`❌ Port ${port} is already in use.`);
      log(`   Please stop the process using port ${port} or change the PORT in .env`);
      log(`   To find the process: netstat -ano | findstr :${port}`);
      process.exit(1);
    } else {
      log(`Server error: ${err.message}`);
      throw err;
    }
  });

  httpServer.listen(
    port,
    process.env.HOST || "0.0.0.0",
    () => {
      log(`serving on port ${port}`);
    },
  );
})();
