import { MongoMemoryReplSet } from "mongodb-memory-server";
import { JSDOM, CookieJar } from "jsdom";
import {
  getByRole,
  getAllByRole,
  getByText,
  getByLabelText,
  findByLabelText,
  findByText,
  findByRole,
  waitFor,
  fireEvent,
} from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createRequire } from "node:module";
import { SourceTextModule } from "node:vm";
import { openFDAFixture, fixtureId, fixtureLabel } from "../step26/fixture.mjs";
const labelFixture = openFDAFixture();
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
// Browsers receive the precompressed files, so each must match what Vite wrote.
const assets = path.join(root, "client/dist/assets");
const compressed = readdirSync(assets).filter((name) => name.endsWith(".gz"));
assert.ok(compressed.length, "Expected precompressed build assets.");
for (const name of compressed)
  assert.ok(gunzipSync(readFileSync(path.join(assets, name))).equals(readFileSync(path.join(assets, name.slice(0, -3)))), name + " does not match its built file");
const serverRequire = createRequire(path.join(root, "server/package.json"));
const mongoose = serverRequire("mongoose"), express = serverRequire("express");
const { createV1 } = await import(pathToFileURL(path.join(root, "server/v1/app.js")).href);
const { db } = await import(pathToFileURL(path.join(root, "server/v1/store.js")).href);
const { createDoseWorker } = await import(pathToFileURL(path.join(root, "server/v1/doseReminders.js")).href);
const { createTelegram } = await import(pathToFileURL(path.join(root, "server/v1/telegram.js")).href);
let c2Clock = null;
const disabledTelegram = createTelegram({token:"",username:""});
const { createRxNorm } = await import(pathToFileURL(path.join(root, "server/v1/rxnorm.js")).href);
const { createOverpass } = await import(pathToFileURL(path.join(root, "server/v1/overpass.js")).href);
let pharmacyLookups = 0;
let hospitalLookups = 0;
const hospitalAdapter = createOverpass({amenity:"hospital",spacingMs:0,fetchImpl:async()=>{
  hospitalLookups++;return Response.json({elements:[{type:"node",id:92,lat:23.747,lon:90.376,tags:{amenity:"hospital",name:"Synthetic DOM hospital",phone:"+8801700000000"}}]});
}});
const overpass = createOverpass({ clock: () => c2Clock?.getTime() ?? Date.now(), spacingMs: 0, fetchImpl: async () => {
  pharmacyLookups++;
  return Response.json({ elements: [{
    type: "node", id: 91, lat: 23.747, lon: 90.376,
    tags: { amenity: "pharmacy", name: "Synthetic DOM pharmacy", phone: "Synthetic contact" },
  }] });
} });
let rxnormDown=false;
const rxnorm=createRxNorm({spacingMs:0,fetchImpl:async url=>{
  if(rxnormDown)throw Error("controlled RxNorm outage");
  const p={rxcui:"198440",name:"acetaminophen 500 MG Oral Tablet",tty:"SCD",suppress:"N"};
  if(url.includes("drugs.json"))return Response.json({drugGroup:{conceptGroup:[{conceptProperties:url.includes("no-match")?[]:[p,{...p,rxcui:"100000",name:"Synthetic second candidate"}]}]}});
  if(url.includes("related.json"))return Response.json({relatedGroup:{rxcui:"198440",conceptGroup:[{tty:"IN",conceptProperties:[{rxcui:"161",name:"acetaminophen",tty:"IN",suppress:"N"}]}]}});
  return Response.json({properties:p});
}});
const replica = await MongoMemoryReplSet.create({
  ...(process.env.MONGOMS_DB_PATH ? { instanceOpts: [{ dbPath: process.env.MONGOMS_DB_PATH }] } : {}),
  binary: { version: "7.0.24" },
  replSet: {
    count: 1,
    args: [
      ...(process.platform === "win32" ? [] : ["--nounixsocket"]),
      "--setParameter",
      "diagnosticDataCollectionEnabled=false",
    ],
  },
});
let server, dom;
let offline = true, htmlList = false, holdList = false, releaseList, staleFinished;
try {
  await mongoose.connect(replica.getUri(), { dbName: "dom_test" });
  await db.init();
  const app = express(),
    origins = [];
  app.use("/api/v1", createV1({ db, origins, rxnorm, overpass, hospitals:hospitalAdapter,openfda:labelFixture.adapter,telegram:disabledTelegram,now:()=>c2Clock?new Date(c2Clock):new Date() }));
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  origins.push(base);
  let jar = new CookieJar();
  const bundle = fs.readFileSync(
    root + "/client/dist" + fs.readFileSync(root + "/client/dist/index.html", "utf8").match(/<script[^>]+src="([^"]+)"/)[1],
    "utf8",
  );
  async function mount() {
    dom?.window.close();
    dom = new JSDOM('<div id="root"></div>', {
      url: base,
      runScripts: "outside-only",
      pretendToBeVisual: true,
      cookieJar: jar,
    });
    dom.window.AbortController = globalThis.AbortController;
    // JSDOM lacks native modal methods. Model open/close state only; this does
    // not claim browser focus trapping, layout or native-dialog accessibility.
    dom.window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
    Object.defineProperty(dom.window.navigator, "geolocation", {
      value: { getCurrentPosition: (_, denied) => denied({ code: 1 }) },
    });
    dom.window.fetch = async (path, opts = {}) => {
      const url = new URL(path, base).href;
      if (offline) throw new TypeError("injected offline transport");
      if (String(path).includes("/prescriptions?")) {
        if (htmlList) { htmlList = false; return new Response("<html>proxy unavailable</html>", { status: 502 }); }
        if (holdList) {
          holdList = false;
          await new Promise((resolve) => { releaseList = resolve; });
          staleFinished = true;
          return new Response(JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "stale session response" } }), { status: 401 });
        }
      }
      const r = await fetch(url, {
        ...opts,
        headers: {
          ...opts.headers,
          Cookie: await jar.getCookieString(url),
          ...(opts.method ? { Origin: base } : {}),
        },
      });
      for (const c of r.headers.getSetCookie()) await jar.setCookie(c, url);
      return r;
    };
    const module = new SourceTextModule(bundle, {
      context: dom.getInternalVMContext(),
      initializeImportMeta(meta) { meta.url = base + "/assets/entry.js"; },
    });
    await module.link(() => { throw new Error("Unexpected static module dependency in the production entry."); });
    await module.evaluate();
    return dom.window.document.body;
  }
  let body = await mount(),
    u = userEvent.setup({ document: dom.window.document });
  async function clickReady(element) {
    await waitFor(() => assert.equal(element.matches(":disabled"), false, "Expected enabled control: " + element.textContent), { container: body });
    await u.click(element);
  }
  await findByText(body, "Cannot reach the server. Check your connection and retry.");
  assert.equal(getByRole(body, "button", { name: "Sign in", exact: true }).disabled, true);
  offline = false;
  await clickReady(getByRole(body, "button", { name: "Reconnect to server", exact: true }));
  await waitFor(() => assert.equal(getByRole(body, "button", { name: "Sign in", exact: true }).disabled, false), { container: body });
  await findByRole(body, "button", { name: "Create a new account" });
  await clickReady(getByRole(body, "button", { name: "Dark mode", exact: true }));
  await waitFor(() => assert.equal(dom.window.document.documentElement.dataset.theme, "dark"), { container: body });
  assert.equal(dom.window.localStorage.getItem("medimate-theme"), "dark");
  await clickReady(getByRole(body, "button", { name: "Light mode", exact: true }));
  await waitFor(() => assert.equal(dom.window.document.documentElement.dataset.theme, "light"), { container: body });
  await clickReady(getByRole(body, "button", { name: "Create a new account" }));
  await u.type(
    getByLabelText(body, "Email", { exact: true }),
    "dom@example.test",
  );
  await u.type(
    getByLabelText(body, "Password", { exact: true }),
    "Synthetic-pass-123!",
  );
  await u.type(getByLabelText(body, "Display name"), "DOM owner");
  await clickReady(
    getByRole(body, "button", { name: "Create account", exact: true }),
  );
  await findByRole(body, "heading", { name: "Hello, DOM owner" });
  // Logout immediately after registration must show sign-in, not registration.
  await clickReady(getByRole(body, "button", { name: "Sign out", exact: true }));
  await findByRole(body, "heading", { name: "Welcome back" });
  await waitFor(() => assert.equal(getByRole(body, "button", { name: "Sign in", exact: true }).disabled, false), { container: body });
  await u.type(getByLabelText(body, "Email", { exact: true }), "dom@example.test");
  await u.type(getByLabelText(body, "Password", { exact: true }), "Synthetic-pass-123!");
  await clickReady(getByRole(body, "button", { name: "Sign in", exact: true }));
  await findByRole(body, "heading", { name: "Hello, DOM owner" });
  await u.type(getByLabelText(body, "Prescription title"), "DOM prescription");
  await u.type(
    getByLabelText(body, "Medicine name", { exact: true }),
    "Demo medicine",
  );
  await u.type(
    getByLabelText(body, "Instructions from prescription"),
    "Synthetic instructions",
  );
  await clickReady(getByRole(body, "button", { name: "Save draft", exact: true }));
  await findByText(body, "DOM prescription", { exact: true });
  await clickReady(
    getByRole(body, "button", { name: "Cabinet", exact: true }),
  );
  await u.type(
    getByLabelText(body, "Medicine name", { exact: true }),
    "DOM cabinet",
  );
  await clickReady(
    getByRole(body, "button", { name: "Save medicine", exact: true }),
  );
  await findByText(body, "DOM cabinet", { exact: true });
  await clickReady(
    getByRole(body, "button", { name: "Care tasks", exact: true }),
  );
  await u.type(getByLabelText(body, "Task title"), "DOM task");
  await clickReady(getByRole(body, "button", { name: "Save task", exact: true }));
  await findByText(body, "DOM task", { exact: true });
  body = await mount();
  u = userEvent.setup({ document: dom.window.document });
  await findByText(body, "DOM prescription", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Sign out", exact: true }));
  await findByRole(body, "heading", { name: "Welcome back" });
  await waitFor(() => assert.equal(getByRole(body, "button", { name: "Sign in", exact: true }).disabled, false), { container: body });
  await u.type(
    getByLabelText(body, "Email", { exact: true }),
    "dom@example.test",
  );
  await u.type(
    getByLabelText(body, "Password", { exact: true }),
    "Synthetic-pass-123!",
  );
  await clickReady(getByRole(body, "button", { name: "Sign in", exact: true }));
  await findByText(body, "DOM prescription", { exact: true });
  // Expired authenticated sessions must return to a usable sign-in form.
  await mongoose.model("Session").updateMany({}, {
    $set: { expiresAt: new Date(0) },
  });
  await clickReady(getByRole(body, "button", { name: "Refresh", exact: true }));
  await findByRole(body, "heading", { name: "Welcome back" });
  await waitFor(() => assert.equal(getByRole(body, "button", { name: "Sign in", exact: true }).disabled, false), { container: body });
  await u.type(getByLabelText(body, "Email", { exact: true }), "dom@example.test");
  await u.type(getByLabelText(body, "Password", { exact: true }), "Synthetic-pass-123!");
  await clickReady(getByRole(body, "button", { name: "Sign in", exact: true }));
  await findByText(body, "DOM prescription", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Sign out", exact: true }));
  await findByRole(body, "heading", { name: "Welcome back" });
  await waitFor(() => assert.equal(getByRole(body, "button", { name: "Sign in", exact: true }).disabled, false), { container: body });
  await u.type(getByLabelText(body, "Email", { exact: true }), "dom@example.test");
  await u.type(getByLabelText(body, "Password", { exact: true }), "Synthetic-pass-123!");
  // A login page left open past expiry must refresh CSRF without a reload.
  await mongoose.model("Session").updateMany({}, {
    $set: { expiresAt: new Date(0) },
  });
  await clickReady(getByRole(body, "button", { name: "Sign in", exact: true }));
  await findByRole(body, "alert");
  await waitFor(() => assert.equal(
    getByRole(body, "button", { name: "Sign in", exact: true }).disabled, false,
  ), { container: body });
  assert.equal(getByLabelText(body, "Email", { exact: true }).value, "dom@example.test");
  await clickReady(getByRole(body, "button", { name: "Sign in", exact: true }));
  await findByText(body, "DOM prescription", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Account and access", exact: true }));
  await findByRole(body, "heading", { name: "Account and access" });
  const display = getByLabelText(body, "Account display name", { exact: true });
  await u.clear(display); await u.type(display, "Reviewed profile");
  await clickReady(getByRole(body, "button", { name: "Save profile", exact: true }));
  await findByRole(body, "heading", { name: "Hello, Reviewed profile" });
  await findByText(body, "Changes saved. Permissions apply on the next server request.");
  await u.type(getByLabelText(body, "New patient name", { exact: true }), "Second DOM patient");
  await clickReady(getByRole(body, "button", { name: "Create patient", exact: true }));
  await findByRole(body, "option", { name: "Second DOM patient", exact: true });
  await waitFor(() => assert.equal(getByRole(body, "button", { name: "Close account settings", exact: true }).disabled, false), { container: body });
  await clickReady(getByRole(body, "button", { name: "Close account settings", exact: true }));
  htmlList = true;
  await clickReady(getByRole(body, "button", { name: "Refresh", exact: true }));
  await findByText(body, "The server returned an unexpected response. Please retry.");
  assert.ok(getByText(body, "DOM prescription", { exact: true }));
  assert.equal(body.textContent.includes("No records yet."), false);
  await clickReady(getByRole(body, "button", { name: "Retry loading records", exact: true }));
  await findByText(body, "DOM prescription", { exact: true });
  await waitFor(() => assert.equal(body.textContent.includes("Retry loading records"), false), { container: body });
  await waitFor(() => assert.equal(getByRole(body, "button", { name: "New draft", exact: true }).disabled, false), { container: body });
  await clickReady(getByRole(body, "button", { name: "New draft", exact: true }));
  const titleField = getByLabelText(body, "Prescription title", { exact: true });
  await u.type(titleField, "   ");
  await u.type(getByLabelText(body, "Medicine name", { exact: true }), "Demo");
  await u.type(getByLabelText(body, "Instructions from prescription", { exact: true }), "Demo instructions");
  await clickReady(getByRole(body, "button", { name: "Save draft", exact: true }));
  await waitFor(() => assert.equal(titleField.getAttribute("aria-invalid"), "true"), { container: body });
  assert.equal(dom.window.document.activeElement, titleField);
  assert.ok(titleField.getAttribute("aria-describedby"));
  holdList = true;
  await clickReady(getByRole(body, "button", { name: "Refresh", exact: true }));
  await findByText(body, "Loading records…");
  await clickReady(getByRole(body, "button", { name: "Cabinet", exact: true }));
  await findByText(body, "DOM cabinet", { exact: true });
  releaseList();
  await waitFor(() => assert.equal(staleFinished, true), { container: body });
  await clickReady(getByRole(body, "button", { name: "Refresh", exact: true }));
  await findByText(body, "DOM cabinet", { exact: true });
  assert.ok(getByRole(body, "heading", { name: "Hello, Reviewed profile" }));
  assert.equal(body.textContent.includes("DOM prescription"), false);
  await clickReady(getByRole(body, "button", { name: "Care tasks", exact: true }));
  await u.type(getByLabelText(body, "Task title", { exact: true }), "Invalid assignee test");
  const assigneeField = getByLabelText(body, "Assign to user ID", { exact: true });
  await u.type(assigneeField, "f".repeat(24));
  await clickReady(getByRole(body, "button", { name: "Save task", exact: true }));
  await waitFor(() => assert.equal(assigneeField.getAttribute("aria-invalid"), "true"), { container: body });
  assert.equal(dom.window.document.activeElement, assigneeField);
  const currentUser = await mongoose.model("User").findOne({emailNormalized:"dom@example.test"});
  const organizer = await mongoose.model("User").create({emailNormalized:"organizer@example.test",displayName:"Organizer"});
  const shared = await mongoose.model("Patient").create({ownerUserId:organizer._id,displayName:"Shared read-only patient",timezone:"Asia/Dhaka",status:"active"});
  await mongoose.model("AccessGrant").create({patientId:shared._id,userId:currentUser._id,permissions:["task.read"]});
  await clickReady(getByRole(body, "button", { name: "Account and access", exact: true }));
  await waitFor(() => assert.equal(getByRole(body, "button", { name: "Refresh account details", exact: true }).disabled, false), { container: body });
  await clickReady(getByRole(body, "button", { name: "Refresh account details", exact: true }));
  await findByRole(body, "option", { name: "Shared read-only patient", exact: true });
  await u.selectOptions(getByRole(body, "combobox", { name: "Patient", exact: true }), String(shared._id));
  await findByText(body, "You do not have permission to create records in this area.");
  assert.equal(getByRole(body, "button", { name: "Save task", exact: true }).disabled, false);
  assert.equal(getByRole(body, "button", { name: "Save task", exact: true }).closest("fieldset").disabled, true);
  assert.equal(body.querySelector('button[aria-current="page"]').textContent.trim(), "Care tasks");
  assert.equal([...body.querySelectorAll("nav button")].length, 1);
  // Step 21: exercise the actual editor rather than marking the create/list demo complete.
  await u.selectOptions(getByRole(body, "combobox", { name: "Patient", exact: true }), (await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await clickReady(getByRole(body, "button", { name: "Prescriptions", exact: true }));
  await findByText(body, "DOM prescription", {exact:true});
  await clickReady(getByRole(body, "button", { name: "Review DOM prescription", exact: true }));
  await findByRole(body, "heading", { name: "Review prescription", exact: true });
  await waitFor(()=>assert.equal(getByLabelText(body,"Dose quantity",{exact:true}).value,""),{container:body});
  await u.type(getByLabelText(body,"Dose quantity",{exact:true}),"1.25");
  await u.selectOptions(getByLabelText(body,"Dose unit",{exact:true}),"tablet");
  await u.type(getByLabelText(body,"Timing from prescription",{exact:true}),"Synthetic timing");
  await u.type(getByLabelText(body,"Duration from prescription",{exact:true}),"Synthetic duration");
  const sharedCabinetItem=await mongoose.model("CabinetItem").findOne({displayName:"DOM cabinet"});
  await findByRole(body,"option",{name:/DOM cabinet/});
  await u.selectOptions(getByLabelText(body,"Saved medicine (optional)",{exact:true}),String(sharedCabinetItem._id));
  await clickReady(getByRole(body,"checkbox",{name:"Needs clarification or review",exact:true}));
  await clickReady(getByRole(body,"button",{name:"Save draft",exact:true}));
  await waitFor(()=>assert.equal(getByRole(body,"button",{name:"Confirm reviewed version",exact:true}).matches(":disabled"),false),{container:body});
  await clickReady(getByRole(body,"checkbox",{name:/^I reviewed line 1:/}));
  await clickReady(getByRole(body,"button",{name:"Confirm reviewed version",exact:true}));
  await findByRole(body,"heading",{name:"Confirmed version 1",exact:true});
  await clickReady(getByRole(body,"button",{name:"Create replacement draft",exact:true}));
  await waitFor(()=>assert.equal(getByLabelText(body,"Dose quantity",{exact:true}).value,"1.25"),{container:body});
  assert.equal(getByLabelText(body,"Saved medicine (optional)",{exact:true}).value,String(sharedCabinetItem._id));
  await u.clear(getByLabelText(body,"Dose quantity",{exact:true}));
  await u.type(getByLabelText(body,"Dose quantity",{exact:true}),"2");
  await clickReady(getByRole(body,"button",{name:"Save draft",exact:true}));
  await waitFor(()=>assert.equal(getByRole(body,"button",{name:"Confirm reviewed version",exact:true}).matches(":disabled"),false),{container:body});
  // The replacement's differences appear before confirmation without pressing Compare.
  await waitFor(()=>assert.match(getByRole(body,"region",{name:"Changes awaiting confirmation"}).textContent,/Dose quantity: 1\.25 → 2/),{container:body});
  await clickReady(getByRole(body,"button",{name:"Compare versions",exact:true}));
  await waitFor(()=>assert.match(getByRole(body,"region",{name:"Version comparison"}).textContent,/Dose quantity: 1\.25 → 2/),{container:body});
  await clickReady(getByRole(body,"checkbox",{name:/^I reviewed line 1:/}));
  await clickReady(getByRole(body,"button",{name:"Confirm reviewed version",exact:true}));
  await findByRole(body,"heading",{name:"Confirmed version 2",exact:true});
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await findByText(body,"DOM prescription",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Review DOM prescription",exact:true}));
  await findByRole(body,"heading",{name:"Confirmed version 2",exact:true});
  await clickReady(getByRole(body,"button",{name:"View version 1",exact:true}));
  await findByRole(body,"heading",{name:"Historical version 1",exact:true});
  const firstVersion=await mongoose.model("PrescriptionVersion").findOne({versionNumber:1});
  assert.equal((await mongoose.model("PrescriptionInstruction").findOne({prescriptionVersionId:firstVersion._id})).doseQuantity.toString(),"1.25");
  assert.equal(String((await mongoose.model("PrescriptionInstruction").findOne({prescriptionVersionId:firstVersion._id})).cabinetItemId),String(sharedCabinetItem._id));
  // Step 22 uses a controlled upstream fixture; the live call is verified separately.
  await clickReady(getByRole(body,"button",{name:"Cabinet",exact:true}));
  await findByText(body,"DOM cabinet",{exact:true});
  await u.type(getByLabelText(body,"Medicine search",{exact:true}),"demo");
  await clickReady(getByRole(body,"button",{name:"Search medicines",exact:true}));
  await findByRole(body,"button",{name:"Select 198440",exact:true});
  assert.equal(getByLabelText(body,"Medicine name",{exact:true}).value,"");
  await clickReady(getByRole(body,"button",{name:"Select 198440",exact:true}));
  await findByRole(body,"heading",{name:"Review selected medicine",exact:true});
  assert.equal(getByLabelText(body,"Medicine name",{exact:true}).readOnly,true);
  await u.type(getByLabelText(body,"Strength (optional)",{exact:true}),"500 MG");
  await u.type(getByLabelText(body,"Form (optional)",{exact:true}),"Oral Tablet");
  await clickReady(getByRole(body,"checkbox",{name:"I reviewed the selected name, strength and form",exact:true}));
  await clickReady(getByRole(body,"button",{name:"Save medicine",exact:true}));
  await findByRole(body,"heading",{name:"Cabinet item",exact:true});
  await waitFor(()=>assert.equal(getByLabelText(body,"Strength (optional)",{exact:true}).value,"500 MG"),{container:body});
  await u.clear(getByLabelText(body,"Strength (optional)",{exact:true}));
  await u.type(getByLabelText(body,"Strength (optional)",{exact:true}),"Reviewed source transcription");
  await u.type(getByLabelText(body,"Reason for change",{exact:true}),"Synthetic correction");
  await clickReady(getByRole(body,"button",{name:"Save changes",exact:true}));
  await findByText(body,"Revision 1 · active",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Archive medicine",exact:true}));
  await findByText(body,"Revision 2 · archived",{exact:true});
  await u.selectOptions(getByLabelText(body,"Cabinet status",{exact:true}),"archived");
  await findByRole(body,"button",{name:"View acetaminophen 500 MG Oral Tablet",exact:true});
  rxnormDown=true;
  await u.clear(getByLabelText(body,"Medicine search",{exact:true}));await u.type(getByLabelText(body,"Medicine search",{exact:true}),"outage");
  await clickReady(getByRole(body,"button",{name:"Search medicines",exact:true}));
  await findByText(body,"RxNorm is unavailable. Retry or add a clearly labelled manual entry.",{exact:true});
  await clickReady(getByRole(body,"button",{name:"New manual entry",exact:true}));
  assert.equal(getByLabelText(body,"Medicine name",{exact:true}).readOnly,false);
  rxnormDown=false;
  await u.clear(getByLabelText(body,"Medicine search",{exact:true}));await u.type(getByLabelText(body,"Medicine search",{exact:true}),"no-match");
  await clickReady(getByRole(body,"button",{name:"Search medicines",exact:true}));
  await findByText(body,"No supported matches. Try another medicine name or add a manual entry.",{exact:true});
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await clickReady(getByRole(body,"button",{name:"Cabinet",exact:true}));
  await u.selectOptions(getByLabelText(body,"Cabinet status",{exact:true}),"archived");
  await clickReady(await findByRole(body,"button",{name:"View acetaminophen 500 MG Oral Tablet",exact:true}));
  await findByText(body,"Revision 0 · active",{exact:true});
  await findByText(body,"Revision 2 · archived",{exact:true});
  // Step 23 remains usable with Telegram disabled; this is not live Telegram evidence.
  await clickReady(getByRole(body,"button",{name:"Care tasks",exact:true}));
  await findByText(body,"DOM task",{exact:true});
  await clickReady(getByRole(body,"button",{name:"View task DOM task",exact:true}));
  await findByText(body,"Task status: open",{exact:true});
  await findByText(body,"Telegram is not configured. Tasks and handover work without it; no Telegram delivery has been verified.",{exact:true});
  assert.equal(getByRole(body,"button",{name:"Generate Telegram linking code",exact:true}).disabled,true);
  await u.type(getByLabelText(body,"New handover note",{exact:true}),"Synthetic DOM handover");
  await clickReady(getByRole(body,"button",{name:"Add handover note",exact:true}));
  await waitFor(() => getByText(getByRole(body,"region",{name:"Handover notes",exact:true}),"Synthetic DOM handover",{exact:true,selector:"p"}),{container:body});
  await clickReady(getByRole(body,"button",{name:"Acknowledge task notice",exact:true}));
  await waitFor(()=>assert.equal(body.textContent.includes("Acknowledged in the app at"),true),{container:body});
  await clickReady(getByRole(body,"button",{name:"Accept task",exact:true}));
  await findByText(body,"Task status: accepted",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Complete task",exact:true}));
  await findByText(body,"Task status: completed",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Reopen task",exact:true}));
  await findByText(body,"Task status: open",{exact:true});
  await findByText(body,"Not acknowledged by the assignee in the app.",{exact:true});
  await u.clear(getByLabelText(body,"Task title",{exact:true}));await u.type(getByLabelText(body,"Task title",{exact:true}),"DOM task reviewed");
  await clickReady(getByRole(body,"button",{name:"Save task changes",exact:true}));
  await findByText(body,"DOM task reviewed",{exact:true});
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await clickReady(getByRole(body,"button",{name:"Care tasks",exact:true}));
  await clickReady(await findByRole(body,"button",{name:"View task DOM task reviewed",exact:true}));
  await findByText(body,"Task status: open",{exact:true});
  await waitFor(() => getByText(getByRole(body,"region",{name:"Handover notes",exact:true}),"Synthetic DOM handover",{exact:true,selector:"p"}),{container:body});
  assert.ok(body.textContent.includes("reopened"));
  // Step 25: actual production schedule editor backed by confirmed A1 + saved B1 IDs.
  const scheduleStart = new Date(); scheduleStart.setUTCDate(scheduleStart.getUTCDate()+1); scheduleStart.setUTCHours(0,0,0,0);
  const scheduleEnd = new Date(scheduleStart.getTime()+3*86400000), domPrescription = await mongoose.model("Prescription").findOne();
  const domLine = await mongoose.model("PrescriptionInstruction").findOne({prescriptionVersionId:domPrescription.currentVersionId});
  const scheduleReview = "I checked the medicine, dose, timing, duration and timezone against the confirmed source; no ambiguity remains.";
  const fillSchedule = async time => {
    await waitFor(()=>assert.equal(getByLabelText(body,"Source prescription",{exact:true}).disabled,false),{container:body});
    await u.selectOptions(getByLabelText(body,"Source prescription",{exact:true}),String(domPrescription._id));
    await findByRole(body,"option",{name:/1\. Demo medicine/});
    await u.selectOptions(getByLabelText(body,"Confirmed instruction",{exact:true}),String(domLine._id));
    await u.clear(getByLabelText(body,"Local times (HH:mm, comma separated)",{exact:true}));
    await u.type(getByLabelText(body,"Local times (HH:mm, comma separated)",{exact:true}),time);
    await u.type(getByLabelText(body,"Effective start UTC",{exact:true}),scheduleStart.toISOString());
    await u.type(getByLabelText(body,"Exclusive end UTC",{exact:true}),scheduleEnd.toISOString());
    await clickReady(getByRole(body,"checkbox",{name:scheduleReview,exact:true}));
    await clickReady(getByRole(body,"button",{name:"Preview schedule",exact:true}));
    await findByRole(body,"heading",{name:"Review schedule preview",exact:true});
  };
  const confirmSchedule = async () => {
    await clickReady(getByRole(body,"checkbox",{name:"I confirm these dose events and the source review.",exact:true}));
    await clickReady(getByRole(body,"button",{name:"Confirm schedule version",exact:true}));
    await findByText(body,"Schedule confirmed and dose events saved.",{exact:true});
  };
  await clickReady(getByRole(body,"button",{name:"Schedule",exact:true}));
  await findByText(body,"No schedules yet.",{exact:true});
  await clickReady(getByRole(body,"button",{name:"New schedule",exact:true}));
  await findByRole(body,"option",{name:"DOM prescription · confirmed",exact:true});
  await fillSchedule("08:00");
  assert.equal(await mongoose.model("Schedule").countDocuments(),0);
  assert.equal(getByLabelText(body,"Quantity per dose",{exact:true}).value,"2");
  // Changing an input invalidates both the preview and the previous source review.
  await u.type(getByLabelText(body,"Local times (HH:mm, comma separated)",{exact:true}),", 20:00");
  assert.ok(!body.textContent.includes("Review schedule preview"));
  assert.equal(getByRole(body,"checkbox",{name:scheduleReview,exact:true}).checked,false);
  await clickReady(getByRole(body,"checkbox",{name:scheduleReview,exact:true}));
  await clickReady(getByRole(body,"button",{name:"Preview schedule",exact:true}));
  await findByRole(body,"heading",{name:"Review schedule preview",exact:true});
  await confirmSchedule();
  await clickReady(getByRole(body,"button",{name:"Edit future schedule",exact:true}));
  await fillSchedule("09:00"); await confirmSchedule();
  await findByText(body,"Schedule version 1",{exact:true}); await findByText(body,"Schedule version 2",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Pause schedule",exact:true}));
  await findByRole(body,"dialog",{name:"Pause this schedule?",exact:true});
  await clickReady(getByRole(body,"button",{name:"Confirm pause",exact:true}));
  await findByText(body,"Schedule status: paused",{exact:true});
  await waitFor(()=>assert.equal(getByLabelText(body,"Resume from UTC",{exact:true}).matches(":disabled"),false),{container:body});
  await u.type(getByLabelText(body,"Resume from UTC",{exact:true}),scheduleStart.toISOString());
  await clickReady(getByRole(body,"button",{name:"Resume schedule",exact:true}));
  await findByText(body,"Schedule status: active",{exact:true});
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await clickReady(getByRole(body,"button",{name:"Schedule",exact:true}));
  await clickReady(await findByRole(body,"button",{name:"View schedule Demo medicine",exact:true}));
  await findByText(body,"Schedule version 1",{exact:true}); await findByText(body,"Schedule version 2",{exact:true});
  await u.selectOptions(getByLabelText(body,"Dose event view",{exact:true}),"history");
  await waitFor(()=>assert.ok(body.textContent.includes("cancelled · replaced")),{container:body});
  assert.equal(await mongoose.model("DoseOccurrence").countDocuments({state:"pending"}),3);
  // A rejected schedule write must release the parent lock after this editor unmounts.
  await mongoose.model("Session").updateMany({userId:(await mongoose.model("User").findOne({emailNormalized:"dom@example.test"}))._id},{$set:{expiresAt:new Date(0)}});
  await clickReady(getByRole(body,"button",{name:"Pause schedule",exact:true}));
  await findByRole(body,"heading",{name:"Welcome back",exact:true});
  await waitFor(()=>assert.equal(getByLabelText(body,"Email",{exact:true}).matches(":disabled"),false),{container:body});
  await u.type(getByLabelText(body,"Email",{exact:true}),"dom@example.test");
  await u.type(getByLabelText(body,"Password",{exact:true}),"Synthetic-pass-123!");
  await clickReady(getByRole(body,"button",{name:"Sign in",exact:true}));
  await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  assert.equal((await mongoose.model("Schedule").findOne()).status,"active");
  // Step 26: create a current B1 identity through the UI, then inspect real persisted B2 facts/notes.
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await clickReady(getByRole(body,"button",{name:"Cabinet",exact:true}));
  await u.type(getByLabelText(body,"Medicine search",{exact:true}),"demo");
  await clickReady(getByRole(body,"button",{name:"Search medicines",exact:true}));
  await clickReady(await findByRole(body,"button",{name:"Select 198440",exact:true}));
  await findByRole(body,"heading",{name:"Review selected medicine",exact:true});
  await u.type(getByLabelText(body,"Strength (optional)",{exact:true}),"500 mg");
  await u.type(getByLabelText(body,"Form (optional)",{exact:true}),"tablet");
  await clickReady(getByRole(body,"checkbox",{name:"I reviewed the selected name, strength and form",exact:true}));
  await clickReady(getByRole(body,"button",{name:"Save medicine",exact:true}));
  await findByRole(body,"heading",{name:"Cabinet item",exact:true});
  const b2Item=await mongoose.model("CabinetItem").findOne({entryType:"external",status:"active"});
  await clickReady(getByRole(body,"button",{name:"Information",exact:true}));
  await findByRole(body,"option",{name:"DOM cabinet · active",exact:true});
  await u.selectOptions(getByLabelText(body,"Cabinet item",{exact:true}),String(sharedCabinetItem._id));
  await clickReady(await findByRole(body,"button",{name:"Find label candidates",exact:true}));
  await findByText(body,"Label information unavailable: this medicine has no verified RxNorm product identity. No name-only match is used.",{exact:true});
  await u.selectOptions(getByLabelText(body,"Cabinet item",{exact:true}),String(b2Item._id));
  await clickReady(await findByRole(body,"button",{name:"Find label candidates",exact:true}));
  await clickReady(await findByRole(body,"button",{name:"Review label "+fixtureId,exact:true}));
  const labelReview="I checked this label applies to the actual product, ingredient, strength and form, and reviewed its passages.";
  await u.type(getByLabelText(body,"Personal note",{exact:true}),"Unsaved note draft");
  await clickReady(getByRole(body,"checkbox",{name:labelReview,exact:true}));
  await clickReady(getByRole(body,"button",{name:"Save selected label",exact:true}));
  await findByText(body,"Source label saved. Personal notes remain separate.",{exact:true});
  assert.equal(getByLabelText(body,"Personal note",{exact:true}).value,"Unsaved note draft");
  assert.equal((await mongoose.model("MedicineCard").findOne()).personalNote,"");
  await u.clear(getByLabelText(body,"Personal note",{exact:true}));
  assert.ok([...body.querySelectorAll("blockquote")].some(e=>e.textContent===fixtureLabel().warnings[0]));
  const b2Source=await mongoose.model("SourceRecord").findOne({provider:"openfda"}).lean();
  labelFixture.control.down=true;
  await clickReady(getByRole(body,"button",{name:"Refresh label candidates",exact:true}));
  await findByText(body,"openFDA is unavailable. Retry later; saved evidence and notes are retained.",{exact:true});
  assert.ok(getByRole(body,"link",{name:"Open original source record",exact:true}));
  await u.type(getByLabelText(body,"Personal note",{exact:true}),"DOM personal note <script>text only</script>");
  await clickReady(getByRole(body,"button",{name:"Save personal note",exact:true}));
  await findByText(body,"Personal note saved separately from source evidence.",{exact:true});
  assert.deepEqual(await mongoose.model("SourceRecord").findById(b2Source._id).lean(),b2Source);
  labelFixture.control.down=false;
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await clickReady(getByRole(body,"button",{name:"Information",exact:true}));
  await findByRole(body,"option",{name:"acetaminophen 500 MG Oral Tablet · active",exact:true});
  await u.selectOptions(getByLabelText(body,"Cabinet item",{exact:true}),String(b2Item._id));
  await waitFor(()=>assert.equal(getByLabelText(body,"Personal note",{exact:true}).value,"DOM personal note <script>text only</script>"),{container:body});
  assert.equal(body.querySelectorAll("script").length,0);
  await clickReady(getByRole(body,"button",{name:"Remove saved label",exact:true}));
  await findByText(body,"Source association removed. Personal note retained.",{exact:true});
  assert.equal(getByLabelText(body,"Personal note",{exact:true}).value,"DOM personal note <script>text only</script>");
  assert.ok(await mongoose.model("SourceRecord").findById(b2Source._id));
  // Step 27 consumes the actual persisted A2 course; advance only this test server's clock.
  c2Clock = new Date(scheduleStart.getTime()+2*86400000+3*3600000+5*60000);
  await clickReady(getByRole(body,"button",{name:"Today",exact:true}));
  await findByRole(body,"heading",{name:"Welcome back",exact:true});
  await u.type(getByLabelText(body,"Email",{exact:true}),"dom@example.test");await u.type(getByLabelText(body,"Password",{exact:true}),"Synthetic-pass-123!");
  await clickReady(getByRole(body,"button",{name:"Sign in",exact:true}));await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await clickReady(getByRole(body,"button",{name:"Today",exact:true}));
  const currentEvents=await mongoose.model("DoseOccurrence").find({state:"pending"}).sort({dueAtUTC:1}).lean();
  const setDoseDate=async value=>{const input=getByLabelText(body,"Local date",{exact:true});await waitFor(()=>assert.equal(input.matches(":disabled"),false),{container:body});fireEvent.change(input,{target:{value}});await clickReady(getByRole(body,"button",{name:"Apply dose filters",exact:true}));};
  const rowFor=async d=>{await waitFor(()=>assert.ok(body.querySelector(`[data-testid="dose-${d._id}"]`),"Missing C2 row; date="+getByLabelText(body,"Local date",{exact:true}).value+"; view="+body.textContent.slice(-5000)),{container:body});return body.querySelector(`[data-testid="dose-${d._id}"]`);};
  await setDoseDate(scheduleStart.toISOString().slice(0,10));
  let row=await rowFor(currentEvents[0]);await clickReady(getByRole(row,"button",{name:"Snooze reminder 10 min",exact:true}));
  await findByText(body,"Reminder deferred 10 minutes. Scheduled time and dose status are unchanged.",{exact:true});
  assert.equal((await mongoose.model("DoseOccurrence").findById(currentEvents[0]._id)).dueAtUTC.toISOString(),currentEvents[0].dueAtUTC.toISOString());
  row=await rowFor(currentEvents[0]);await clickReady(getByRole(row,"button",{name:"Record taken",exact:true}));await findByText(body,"Current state: taken",{exact:false});
  await u.selectOptions(getByLabelText(body,"Corrected dose state",{exact:true}),"skipped");await u.type(getByLabelText(body,"Reason for correction",{exact:true}),"Synthetic DOM correction");
  await clickReady(getByRole(body,"button",{name:"Save dose correction",exact:true}));await findByText(body,"Synthetic DOM correction",{exact:true,selector:"p"});
  const dayTwo=new Date(scheduleStart.getTime()+86400000).toISOString().slice(0,10);await setDoseDate(dayTwo);row=await rowFor(currentEvents[1]);
  await clickReady(getByRole(row,"button",{name:"Record taken",exact:true}));await findByText(body,"Saved to dose history.",{exact:true});
  await clickReady(getByRole(body,"checkbox",{name:"I request generic dose reminders for this patient’s owner through their linked private Telegram account.",exact:true}));
  await clickReady(getByRole(body,"button",{name:"Save dose reminder preference",exact:true}));await findByText(body,"Owner reminder preference saved. Channel readiness is shown separately.",{exact:true});
  const c2Worker=createDoseWorker({db,telegram:disabledTelegram,now:()=>new Date(c2Clock)});await c2Worker.queueDue();
  assert.equal(await mongoose.model("DoseReminderJob").countDocuments({status:"disabled"}),1);
  body=await mount();u=userEvent.setup({document:dom.window.document});await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await clickReady(getByRole(body,"button",{name:"Today",exact:true}));
  await setDoseDate(new Date(scheduleStart.getTime()+2*86400000).toISOString().slice(0,10));row=await rowFor(currentEvents[2]);await clickReady(getByRole(row,"button",{name:"View history",exact:true}));
  await findByText(body,"NOT_CONFIGURED",{exact:false});assert.equal((await mongoose.model("DoseOccurrence").findById(currentEvents[2]._id)).state,"pending");
  assert.equal(await mongoose.model("DoseAction").countDocuments(),4);assert.equal(await mongoose.model("DoseReminderAttempt").countDocuments(),0);
  await clickReady(getByRole(body,"button",{name:"Inventory and refills",exact:true}));
  const medicine = await findByLabelText(body, "Medicine for inventory", { exact: true });
  await waitFor(() => assert.ok([...medicine.options].some(
    (option) => option.value === String(currentEvents[1].cabinetItemId),
  )), { container: body });
  await u.selectOptions(medicine, String(currentEvents[1].cabinetItemId));
  await u.selectOptions(await findByLabelText(body, "Stock unit", { exact: true }), "tablet");
  const threshold = getByLabelText(body, "Low stock threshold", { exact: true });
  await u.clear(threshold);
  await u.type(threshold, "1");
  await clickReady(getByRole(body, "button", { name: "Save inventory settings", exact: true }));
  await u.type(await findByLabelText(body, "Quantity change (tablet)", { exact: true }), "3");
  await clickReady(getByRole(body, "button", { name: "Save stock entry", exact: true }));
  await findByText(body, "Stock balance: 3 tablet", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Review and post deduction", exact: true }));
  await findByText(body, "Stock balance: 1 tablet", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Create checklist from low stock", exact: true }));
  await findByRole(body, "heading", { name: /Open checklist/ });
  await clickReady(getByRole(body, "button", { name: "Use device location", exact: true }));
  await findByText(body, "Device location unavailable. Enter a public area center below.", { exact: true });
  assert.equal(pharmacyLookups, 0);
  await u.type(getByLabelText(body, "Area latitude", { exact: true }), "23.7465");
  await u.type(getByLabelText(body, "Area longitude", { exact: true }), "90.376");
  await clickReady(getByRole(body, "button", { name: "Search pharmacies", exact: true }));
  await clickReady(await findByRole(body, "button", { name: "Save Synthetic DOM pharmacy as preferred pharmacy", exact: true }));
  await findByText(body, "Preferred pharmacy saved.", { exact: true });
  assert.equal(pharmacyLookups, 1);
  const refillChecklist = await mongoose.model("RefillList").findOne({ status: "open" });
  await clickReady(await findByRole(body, "checkbox", { name: "Include saved pharmacy", exact: true }));
  const checklistInput = getByLabelText(body, "Refill checklist", { exact: true });
  const assigneeInput = getByLabelText(body, "Collection assignee", { exact: true });
  await u.selectOptions(checklistInput, String(refillChecklist._id));
  await u.selectOptions(assigneeInput, String(currentUser._id));
  assert.equal(checklistInput.value, String(refillChecklist._id));
  assert.equal(assigneeInput.value, String(currentUser._id));
  await clickReady(getByRole(body, "button", { name: "Create collection task", exact: true }));
  await findByText(body, "Collection task created. See Caregiver tasks.", { exact: true });
  const collectionTask = await mongoose.model("Task").findOne({ refillListId: refillChecklist._id });
  await findByText(body, "Collection task linked · " + collectionTask._id, { exact: true });
  assert.equal(collectionTask.pharmacySnapshot.name, "Synthetic DOM pharmacy");
  await u.selectOptions(await findByLabelText(body, "Collection state", { exact: true }), "collected");
  await clickReady(getByRole(body, "button", { name: "Save checklist item", exact: true }));
  await clickReady(await findByRole(body, "button", { name: "Complete checklist", exact: true }));
  await findByRole(body, "heading", { name: /Completed checklist/ });
  await findByText(body, "Stock balance: 1 tablet", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Care tasks", exact: true }));
  await clickReady(await findByRole(body, "button", { name: /Collect a refill/ }));
  await findByRole(body, "heading", { name: "Saved collection location", exact: true });
  await findByRole(body, "link", { name: "Synthetic DOM pharmacy on OpenStreetMap", exact: true });
  await clickReady(getByRole(body,"button",{name:"Today",exact:true}));
  await setDoseDate(dayTwo);
  row = await rowFor(currentEvents[1]);
  await findByText(row, "Inventory: deducted", { exact: true });
  await clickReady(getByRole(body,"button",{name:"Ingredient review",exact:true}));
  await clickReady(await findByRole(body,"button",{name:"Review ingredients for acetaminophen 500 MG Oral Tablet",exact:true}));
  await findByRole(body,"heading",{name:"Confirm product ingredients",exact:true});
  assert.equal(getByRole(body,"button",{name:"Save ingredient confirmation",exact:true}).disabled,true);
  await u.click(getByRole(body,"checkbox",{name:/I checked that the selected product/}));
  await clickReady(getByRole(body,"button",{name:"Save ingredient confirmation",exact:true}));
  await waitFor(async () => assert.equal(await mongoose.model("IngredientConfirmation").countDocuments(),1),{container:body});
  await clickReady(getByRole(body,"checkbox",{name:/^acetaminophen 500 MG Oral Tablet —/}));
  await clickReady(getByRole(body,"checkbox",{name:/^DOM cabinet —/}));
  await clickReady(getByRole(body,"button",{name:"Compare selected medicines",exact:true}));
  await findByRole(body,"heading",{name:"Insufficient ingredient information",exact:true});
  await u.type(getByRole(body,"textbox",{name:"Acknowledgement note",exact:true}),"Synthetic B3 follow-up note");
  await clickReady(getByRole(body,"button",{name:"Acknowledge this review",exact:true}));
  await findByText(body,/Acknowledged .*Synthetic B3 follow-up note/);
  body=await mount(); u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await clickReady(await findByRole(body,"button",{name:"Ingredient review",exact:true}));
  await clickReady(await findByRole(body,"button",{name:/^Insufficient ingredient information ·/}));
  await findByText(body,/Acknowledged .*Synthetic B3 follow-up note/);
  // Step 33 uses a controlled saved label, preserving exact text in the UI.
  const eduCard=await mongoose.model("MedicineCard").findOne();
  const eduItem=await db.one("CabinetItem",{_id:eduCard.cabinetItemId});
  const eduIdentity=await db.one("SourceRecord",{_id:eduItem.sourceRecordId});
  const eduSource=await db.insert("SourceRecord",{provider:"openfda",sourceUrl:"https://api.fda.gov/drug/label.json",retrievedAt:new Date(),sourceVersion:"synthetic-1",snapshot:{rxcui:eduIdentity.externalId}});
  await db.update("MedicineCard",{_id:eduCard._id},{availability:"available",sourceRecordId:eduSource._id,itemSnapshot:{revision:eduItem.revision,rxcui:eduIdentity.externalId},selectedPassages:[{key:"warnings",index:0,text:"Synthetic educational excerpt <script>untrusted()</script>"}]});
  await clickReady(getByRole(body,"button",{name:"Educational assistant",exact:true}));
  const eduMedicine=await findByLabelText(body,"Medicine for educational question",{exact:true});
  await findByRole(body,"option",{name:eduItem.displayName,exact:true});
  await u.selectOptions(eduMedicine,String(eduItem._id));
  await clickReady(getByRole(body,"button",{name:"Find cited passages",exact:true}));
  await findByRole(body,"heading",{name:"Cited label excerpts",exact:true});
  await findByText(body,"Synthetic educational excerpt <script>untrusted()</script>",{exact:true});
  assert.equal(body.querySelectorAll("blockquote script").length,0);
  await clickReady(getByRole(body,"button",{name:"Mark helpful",exact:true}));
  await findByText(body,"Feedback: helpful",{exact:true});
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await clickReady(getByRole(body,"button",{name:"Educational assistant",exact:true}));
  await clickReady(await findByRole(body,"button",{name:"What warnings are in the label?",exact:true}));
  await findByText(body,"Feedback: helpful",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Delete saved question and excerpts",exact:true}));
  await waitFor(()=>assert.equal(!!body.querySelector('[aria-label="Educational answer"]'),false),{container:body});
  assert.equal((await mongoose.model("EducationalAnswer").findOne()).question,"");
  // Step 34 owner configuration -> persisted worker escalation -> ack/resolve.
  const followupPatient=await mongoose.model("Patient").findOne({displayName:"DOM owner"});
  await db.insert("AccessGrant",{patientId:followupPatient._id,userId:organizer._id,permissions:["dose.read","dose.record","task.read","task.write"],revokedAt:null});
  await clickReady(getByRole(body,"button",{name:"Dose follow-up",exact:true}));
  await findByRole(body,"heading",{name:"Owner follow-up preferences",exact:true});
  await u.click(getByRole(body,"checkbox",{name:"Enable caregiver follow-up",exact:true}));
  await u.clear(getByLabelText(body,"Follow-up delay in minutes",{exact:true}));await u.type(getByLabelText(body,"Follow-up delay in minutes",{exact:true}),"10");
  await u.selectOptions(getByLabelText(body,"Follow-up caregiver",{exact:true}),String(organizer._id));
  await u.click(getByRole(body,"checkbox",{name:/I consent to sending generic follow-up task notices/}));
  await clickReady(getByRole(body,"button",{name:"Save follow-up preferences",exact:true}));
  await waitFor(async()=>assert.equal((await mongoose.model("FollowupSettings").findOne()).enabled,true),{container:body});
  c2Clock=new Date(new Date(currentEvents.at(-1).dueAtUTC).getTime()+20*60000);
  const {createFollowupWorker}=await import(pathToFileURL(path.join(root,"server/v1/followup-worker.js")).href);
  await createFollowupWorker({db,telegram:disabledTelegram,now:()=>new Date(c2Clock)}).queueDue();
  await clickReady(getByRole(body,"button",{name:"Refresh follow-ups",exact:true}));
  await waitFor(()=>assert.ok(getAllByRole(body,"button",{name:/^overdue-unconfirmed ·/}).length),{container:body});
  await clickReady(getAllByRole(body,"button",{name:/^overdue-unconfirmed ·/})[0]);
  await findByRole(body,"heading",{name:"Follow-up: overdue-unconfirmed",exact:true});
  await clickReady(getByRole(body,"button",{name:"Acknowledge follow-up",exact:true}));
  await findByRole(body,"heading",{name:"Follow-up: acknowledged",exact:true});
  await waitFor(()=>assert.equal(getByLabelText(body,"Follow-up outcome",{exact:true}).matches(":disabled"),false),{container:body});
  await u.selectOptions(getByLabelText(body,"Follow-up outcome",{exact:true}),"unable_to_contact");
  await u.type(getByLabelText(body,"Follow-up note",{exact:true}),"Synthetic C3 follow-up note");
  await clickReady(getByRole(body,"button",{name:"Resolve follow-up",exact:true}));
  await findByText(body,"Resolved: unable_to_contact · Synthetic C3 follow-up note",{exact:true});
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),String(followupPatient._id));
  await clickReady(getByRole(body,"button",{name:"Dose follow-up",exact:true}));
  await clickReady(await findByRole(body,"button",{name:/^resolved ·/}));
  await findByText(body,"Resolved: unable_to_contact · Synthetic C3 follow-up note",{exact:true});
  // Step 35 analytics and health notes share the frozen PDF projection.
  await clickReady(getByRole(body,"button",{name:"Visit reports",exact:true}));
  const reportFrom=new Date(new Date(currentEvents[0].dueAtUTC).getTime()-86400000).toISOString();
  const reportTo=new Date(c2Clock.getTime()+86400000).toISOString();
  await u.clear(getByLabelText(body,"Report from UTC",{exact:true}));await u.type(getByLabelText(body,"Report from UTC",{exact:true}),reportFrom);
  await u.clear(getByLabelText(body,"Report to UTC",{exact:true}));await u.type(getByLabelText(body,"Report to UTC",{exact:true}),reportTo);
  await clickReady(getByRole(body,"button",{name:"Load analytics",exact:true}));
  await findByRole(body,"heading",{name:"Recorded occurrence counts",exact:true});
  await waitFor(()=>assert.equal(getByLabelText(body,"Visit note",{exact:true}).matches(":disabled"),false),{container:body});
  await u.type(getByLabelText(body,"Visit note",{exact:true}),"Synthetic C4 visit discussion");
  await u.clear(getByLabelText(body,"Note recorded at UTC",{exact:true}));await u.type(getByLabelText(body,"Note recorded at UTC",{exact:true}),c2Clock.toISOString());
  await clickReady(getByRole(body,"button",{name:"Save health note",exact:true}));
  await findByText(body,"Synthetic C4 visit discussion",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Generate private PDF",exact:true}));
  await findByRole(body,"heading",{name:"Saved visit report",exact:true});
  const reportSnapshot=(await mongoose.model("ReportExport").findOne()).snapshot;
  const expectedReportCounts=[reportSnapshot.taken,reportSnapshot.skipped,reportSnapshot.pending,reportSnapshot.overdueUnconfirmed,reportSnapshot.cancelled];
  assert.deepEqual([...getByRole(body,"region",{name:"Live analytics",exact:true}).querySelectorAll("dd")].map(x=>Number(x.textContent)),expectedReportCounts);
  assert.deepEqual([...getByRole(body,"region",{name:"Saved visit report",exact:true}).querySelectorAll("dd")].map(x=>Number(x.textContent)),expectedReportCounts);
  await findByRole(body,"button",{name:"Download private PDF",exact:true});
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),String(followupPatient._id));
  await clickReady(getByRole(body,"button",{name:"Visit reports",exact:true}));
  await clickReady(await findByRole(body,"button",{name:/^Open saved export ·/}));
  await findByRole(body,"heading",{name:"Saved visit report",exact:true});
  assert.deepEqual([...getByRole(body,"region",{name:"Saved visit report",exact:true}).querySelectorAll("dd")].map(x=>Number(x.textContent)),expectedReportCounts);
  // C5: independent authenticated recipient, consent, disabled-channel incident,
  // acknowledgement, simulation-only request and cancellation/closure notice.
  const ownerJar=jar,recipientJar=new CookieJar();
  const csrfResponse=await fetch(base+"/api/v1/auth/csrf");for(const cookie of csrfResponse.headers.getSetCookie())await recipientJar.setCookie(cookie,base);
  const recipientCsrf=(await csrfResponse.json()).data.csrfToken;
  const registration=await fetch(base+"/api/v1/auth/register",{method:"POST",headers:{"Content-Type":"application/json","X-CSRF-Token":recipientCsrf,"Idempotency-Key":crypto.randomUUID(),Cookie:await recipientJar.getCookieString(base+"/api/v1")},body:JSON.stringify({email:"sos-recipient@example.test",password:"Synthetic-pass-123!",displayName:"Synthetic SOS DOM recipient"})});
  assert.equal(registration.status,201);for(const cookie of registration.headers.getSetCookie())await recipientJar.setCookie(cookie,base);
  const recipientUser=(await registration.json()).data.user;
  await clickReady(getByRole(body,"button",{name:"SOS coordination",exact:true}));
  await findByRole(body,"heading",{name:"Emergency contacts",exact:true});
  await u.type(getByLabelText(body,"Contact display name",{exact:true}),"Synthetic SOS recipient");
  await u.type(getByLabelText(body,"Recipient account ID",{exact:true}),recipientUser.id);
  await u.type(getByLabelText(body,"Contact phone (optional)",{exact:true}),"+8801700000000");
  await clickReady(getByRole(body,"button",{name:"Invite emergency contact",exact:true}));
  await findByText(body,"Synthetic SOS recipient · pending · consent required",{exact:true});
  jar=recipientJar;body=await mount();u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Synthetic SOS DOM recipient"});
  await clickReady(getByRole(body,"button",{name:"Emergency inbox",exact:true}));
  await clickReady(await findByRole(body,"button",{name:"Accept SOS contact invitation",exact:true}));
  await findByRole(body,"button",{name:"Revoke my SOS contact consent",exact:true});
  assert.equal(getByRole(body,"button",{name:"Generate my Telegram linking code",exact:true}).disabled,true);
  jar=ownerJar;body=await mount();u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),String(followupPatient._id));
  await clickReady(getByRole(body,"button",{name:"SOS coordination",exact:true}));
  await findByText(body,"Synthetic SOS recipient · active",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Use optional device location",exact:true}));
  await findByText(body,"Incident location: denied",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Review SOS activation",exact:true}));
  await findByRole(body,"dialog",{name:"Activate this SOS incident?",exact:true});
  await clickReady(getByRole(body,"button",{name:"Cancel",exact:true}));
  assert.equal(await mongoose.model("SosIncident").countDocuments(),0);
  await clickReady(getByRole(body,"button",{name:"Review SOS activation",exact:true}));
  await clickReady(getByRole(body,"button",{name:"Confirm SOS activation",exact:true}));
  await findByRole(body,"heading",{name:"SOS incident: active",exact:true});
  assert.equal(await mongoose.model("SosIncident").countDocuments(),1);
  const sosJob=await mongoose.model("SosJob").findOne();assert.equal(sosJob.status,"disabled");assert.equal(sosJob.attemptCount,0);
  await clickReady(getByRole(body,"button",{name:"Create simulated provider request",exact:true}));
  await findByText(body,/simulated: simulated_request_only/);
  await waitFor(()=>assert.equal(getByLabelText(body,"Hospital area latitude",{exact:true}).matches(":disabled"),false),{container:body});
  await u.type(getByLabelText(body,"Hospital area latitude",{exact:true}),"23.7465");await u.type(getByLabelText(body,"Hospital area longitude",{exact:true}),"90.376");
  await clickReady(getByRole(body,"button",{name:"Search hospital map listings",exact:true}));
  await findByRole(body,"link",{name:"Synthetic DOM hospital",exact:true});assert.equal(hospitalLookups,1);
  jar=recipientJar;body=await mount();u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Synthetic SOS DOM recipient"});
  await clickReady(getByRole(body,"button",{name:"Emergency inbox",exact:true}));
  await clickReady(await findByRole(body,"button",{name:"Acknowledge SOS incident",exact:true}));
  await findByText(body,"You acknowledged this incident.",{exact:true});
  jar=ownerJar;body=await mount();u=userEvent.setup({document:dom.window.document});
  await findByRole(body,"heading",{name:"Hello, Reviewed profile"});
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),String(followupPatient._id));
  await clickReady(getByRole(body,"button",{name:"SOS coordination",exact:true}));
  await clickReady(await findByRole(body,"button",{name:/^active SOS ·/}));
  await findByText(body,/Contact .* acknowledged at/);
  await clickReady(getByRole(body,"button",{name:"Review incident cancellation",exact:true}));
  await u.type(getByLabelText(body,"Cancellation reason",{exact:true}),"Synthetic classroom incident completed");
  await clickReady(getByRole(body,"button",{name:"Confirm incident cancellation",exact:true}));
  await findByRole(body,"heading",{name:"SOS incident: cancelled",exact:true});
  assert.equal(await mongoose.model("SosJob").countDocuments({kind:"cancelled"}),1);
  assert.equal(await mongoose.model("SosAcknowledgement").countDocuments(),1);
  const followupCount=await mongoose.model("DoseFollowup").countDocuments();
  const counts = {
    prescriptions: await mongoose.model("Prescription").countDocuments(),
    cabinet: await mongoose.model("CabinetItem").countDocuments(),
    tasks: await mongoose.model("Task").countDocuments(),
    schedules: await mongoose.model("Schedule").countDocuments(),
    medicineCards: await mongoose.model("MedicineCard").countDocuments(),
    doseActions: await mongoose.model("DoseAction").countDocuments(),
    stockTransactions: await mongoose.model("StockTransaction").countDocuments(),
    refillLists: await mongoose.model("RefillList").countDocuments(),
    pharmacyPreferences: await mongoose.model("PharmacyPreference").countDocuments(),
  };
  assert.deepEqual(counts, { prescriptions: 1, cabinet: 3, tasks: 2+followupCount, schedules: 1, medicineCards: 1, doseActions: 4, stockTransactions: 2, refillLists: 1, pharmacyPreferences: 1 });
  fs.writeFileSync(
    process.env.MEDIMATE_DOM_REPORT || root + "/docs/evidence/step18-dom.json",
    JSON.stringify(
      {
        runAt: new Date().toISOString(),
        runner:
          "JSDOM + Testing Library user-event; production React bundle; real MongoDB 7.0.24 replica set",
        passed: [
          "registration",
          "prescription create/list",
          "cabinet create/list",
          "task create/list",
          "remount persistence",
          "logout/login",
          "patient rediscovery",
          "authenticated session expiry and sign-in recovery",
          "anonymous session expiry and explicit CSRF retry",
          "account profile edit and patient creation",
          "Step 20 offline startup reconnect",
          "Step 20 non-JSON list error retains records and retries",
          "Step 20 whitespace and server field errors focus associated inputs",
          "Step 20 slow stale 401 cannot replace current tab or log out",
          "Step 20 permission-aware navigation and read-only controls",
          "Step 21 edit/review/confirm and replacement comparison",
          "Step 21 remount preserves confirmed version and prior instructions",
          "Step 22 explicit external selection, review, edit and archive",
          "Step 22 no-match/outage manual fallback and archived history after remount",
          "Step 23 handover, explicit acknowledgement, accept/complete/reopen and edit after remount",
          "Step 23 Telegram disabled status is explicit; live delivery remains unverified",
          "Step 24 explicit saved-medicine association survives replacement and remount in the shared patient workflow",
          "Step 25 A1/B1 source selection, invalidated preview, explicit schedule confirmation, future replacement, pause/resume, persisted history after remount",
          "Step 25 expired-session write releases parent busy lock and permits sign-in without replaying the rejected mutation",
          "Step 26 current cabinet identity to explicit label review/selection, exact source text, separate note during outage, persistence/remount, escaped note text and source removal retaining note/immutable source",
          "Step 27 actual A2 events to snooze/taken/skipped correction and immutable history, separate owner consent/disabled reminders, date filtering and persistence after remount",
          "Step 30 recorded dose review to opening count, explicit deduction, low-stock checklist, completion without stock mutation and deducted status in the dose view",
          "Step 31 denied device location, entered area center, controlled Overpass search, saved preference and linked C1 task with the saved listing",
          "Step 32 product/ingredient confirmation, mixed confirmed/manual comparison remains insufficient, acknowledgement note and persistence after remount",
          "Step 33 exact cited label excerpt, escaped source text, saved feedback, reload persistence and question/excerpt deletion",
          "Step 34 owner consent and caregiver selection, disabled-provider worker escalation, acknowledgement/resolution and reload persistence; dose actions unchanged",
          "Step 35 range analytics, saved visit note, generated PDF snapshot counts equal the screen, export rediscovery after reload",
          "Step 36 C5 separate recipient consent, linking-disabled status, cancelled review without activation, denied location, one disabled alert, explicit provider simulation, hospital fixture search, recipient acknowledgement and closure notice after remount",
        ],
        counts,
        limitations:
          "JSDOM does not verify browser layout or accessibility; see separate Step 19 browser smoke evidence.",
      },
      null,
      2,
    ),
  );
  console.log("DOM integration passed", counts);
} finally {
  dom?.window.close();
  if (server) await new Promise((r) => server.close(r));
  await mongoose.disconnect();
  await replica.stop();
}
