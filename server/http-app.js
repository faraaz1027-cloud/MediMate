// Puts the website and the API together on one address.
//
// With one address, the browser sends the sign-in cookie by itself, and other
// websites cannot use it.
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { createApi } from "./core/api.js";

// What our pages may load. The browser blocks everything else, also when someone
// manages to put a script in a page.
const CONTENT_RULES = [
  "default-src 'self'",
  // Reading a prescription photo (A1) uses Tesseract, which comes from jsDelivr.
  "script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'",
  "worker-src 'self' blob: https://cdn.jsdelivr.net",
  "connect-src 'self' https://cdn.jsdelivr.net data: blob:",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  // C4 shows a report that this page has loaded itself.
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// Returns the app, and `finish`. Call `finish` after adding your own routes,
// because it answers every address that nobody else has answered.
export function createHttpApp({ db, config, readiness, services = {} }) {
  const app = express();
  app.disable("x-powered-by");
  app.use(addSafetyHeaders);
  app.get("/api/health", createHealthCheck(readiness));
  app.use(
    "/api/v1",
    createApi({
      db,
      ...services,
      origins: config.origins,
      secure: config.production,
    }),
  );

  function finish() {
    app.use("/api", (_req, res) => sendNotFound(res, "API route not found."));
    if (config.serveClient) addWebsite(app, config.clientDir);
    app.use((_req, res) => sendNotFound(res, "Route not found."));
    app.use(sendError);
    return app;
  }

  return { app, finish };
}

// --- Answers that every address can give ---------------------------------------

function addSafetyHeaders(_req, res, next) {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": CONTENT_RULES,
  });
  next();
}

// Says whether the server and its database work. Hosting services ask this.
function createHealthCheck(isReady) {
  return async (_req, res) => {
    let isConnected = false;
    try {
      isConnected = Boolean(await isReady());
    } catch {
      // Not connected, which is the answer.
    }
    res
      .set("Cache-Control", "no-store")
      .status(isConnected ? 200 : 503)
      .json({ database: isConnected ? "connected" : "unavailable" });
  };
}

function sendNotFound(res, message) {
  res.status(404).json({ error: { code: "NOT_FOUND", message } });
}

// Express knows that this handles errors, because it has four parameters.
function sendError(error, _req, res, _next) {
  if (error.type === "entity.parse.failed") {
    res.status(400).json({ error: "Invalid JSON." });
  } else if (error.type === "entity.too.large") {
    res.status(413).json({ error: "Request is too large." });
  } else {
    res.status(503).json({
      error: "Request unavailable. Check the connection and retry.",
    });
  }
}

// --- The website ---------------------------------------------------------------

// `folder` has the result of `npm run build`.
function addWebsite(app, folder) {
  const startPage = path.join(folder, "index.html");
  if (!fs.existsSync(startPage)) {
    throw new Error(
      "Build the Vite client before starting with SERVE_CLIENT=true.",
    );
  }
  app.use(createSmallFileSender(folder));
  app.use(
    express.static(folder, {
      index: false,
      setHeaders(res, file) {
        // Vite gives a changed file a new name, so a browser can keep it forever.
        const isAsset = file.includes(`${path.sep}assets${path.sep}`);
        res.set(
          "Cache-Control",
          isAsset ? "public, max-age=31536000, immutable" : "no-cache",
        );
      },
    }),
  );
  // All pages are one file. The browser reads the rest of the address itself.
  app.get(/.*/, (req, res, next) => {
    const isFile = path.extname(req.path) || /(^|\/)\./.test(req.path);
    if (isFile || !req.accepts("html")) {
      next();
      return;
    }
    res.set("Cache-Control", "no-store").sendFile(startPage);
  });
}

// The build also makes a compressed copy (.gz) of every script and style, which
// loads faster. Browsers that can unpack it get that copy.
function createSmallFileSender(folder) {
  return (req, res, next) => {
    const isAsset = /^\/assets\/[A-Za-z0-9_.-]+\.(js|css)$/.test(req.path);
    if (!isAsset) {
      next();
      return;
    }
    res.vary("Accept-Encoding");
    const canSendSmall =
      ["GET", "HEAD"].includes(req.method) &&
      !req.headers.range &&
      req.acceptsEncodings("gzip") &&
      fs.existsSync(path.join(folder, `${req.path}.gz`));
    if (canSendSmall) {
      const isScript = req.path.endsWith(".js");
      res.type(isScript ? "application/javascript" : "text/css");
      res.set("Content-Encoding", "gzip");
      // express.static, the next step, now finds the compressed copy.
      const searchStart = req.url.indexOf("?");
      const searchPart = searchStart < 0 ? "" : req.url.slice(searchStart);
      req.url = `${req.path}.gz${searchPart}`;
    }
    next();
  };
}
