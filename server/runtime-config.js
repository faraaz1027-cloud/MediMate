// Reads the settings of the server, and refuses to start with a wrong one. A
// clear message at the start is better than a strange problem later.
//
// On a student's computer almost nothing has to be set. On a real server
// (NODE_ENV=production) everything has to be given, and only HTTPS is allowed.
import path from "node:path";
import { fileURLToPath } from "node:url";

export const projectRoot = fileURLToPath(new URL("../", import.meta.url));

const LOCAL_DATABASE = "mongodb://127.0.0.1:27017/medimate_demo";
const LOCAL_WEBSITES = "http://localhost:5173,http://127.0.0.1:5173";

export function runtimeConfig(env = process.env) {
  const production = env.NODE_ENV === "production";
  return {
    production,
    port: readPort(env.PORT || (production ? 10000 : 3001)),
    mongoUri: readDatabase(env.MONGODB_URI || (!production && LOCAL_DATABASE)),
    origins: readWebsites(
      env.ALLOWED_ORIGINS || (!production && LOCAL_WEBSITES),
      production,
    ),
    // 127.0.0.1 can only be opened on this computer, 0.0.0.0 from everywhere.
    host: env.HOST || (production ? "0.0.0.0" : "127.0.0.1"),
    serveClient: readYesOrNo(env.SERVE_CLIENT, production),
    clientDir: path.join(projectRoot, "client", "dist"),
  };
}

function readPort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }
  return port;
}

function readDatabase(address) {
  if (!address || !/^mongodb(\+srv)?:\/\/\S+$/.test(address)) {
    throw new Error(
      "Set MONGODB_URI privately to the application's replica-set database.",
    );
  }
  return address;
}

// Only pages from these websites may send changes to the server. The setting is
// a list with commas. Returns them without doubles.
function readWebsites(text, production) {
  if (!text) {
    throw new Error("Set ALLOWED_ORIGINS to the deployed HTTPS web origin.");
  }
  const websites = text.split(",").map((one) => readWebsite(one, production));
  return [...new Set(websites)];
}

// An "origin" is the first part of an address, such as https://example.com.
function readWebsite(text, production) {
  const url = URL.parse(text.trim());
  const protocols = production ? ["https:"] : ["https:", "http:"];
  const isOrigin =
    url &&
    protocols.includes(url.protocol) &&
    !url.hostname.includes("*") &&
    url.pathname === "/" &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash;
  if (!isOrigin) {
    throw new Error(
      "ALLOWED_ORIGINS must contain exact web origins (HTTPS in production).",
    );
  }
  return url.origin;
}

function readYesOrNo(value, standard) {
  if (value === undefined) return standard;
  if (!["true", "false"].includes(value)) {
    throw new Error("SERVE_CLIENT must be true or false.");
  }
  return value === "true";
}

// Saving several records together, or none of them, is called a transaction.
// MongoDB can only do that as a "replica set", also when it is one computer.
export async function requireTransactions(connection) {
  const hello = await connection.db.admin().command({ hello: 1 });
  const isReplicaSet = Boolean(hello.setName) || hello.msg === "isdbgrid";
  const hasSessions = (hello.logicalSessionTimeoutMinutes ?? null) !== null;
  if (!isReplicaSet || !hasSessions) {
    throw new Error(
      "The deployed API requires a transaction-capable MongoDB replica set or mongos.",
    );
  }
}
