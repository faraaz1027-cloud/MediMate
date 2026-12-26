import { MongoMemoryReplSet } from "mongodb-memory-server";
import { JSDOM, CookieJar } from "jsdom";
import {
  getByRole,
  queryByRole,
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
const { createApi } = await import(pathToFileURL(path.join(root, "server/core/api.js")).href);
const { db } = await import(pathToFileURL(path.join(root, "server/core/database.js")).href);
const { createDoseWorker } = await import(pathToFileURL(path.join(root, "server/features/doses/reminders.js")).href);
const { createTelegram } = await import(pathToFileURL(path.join(root, "server/core/telegram.js")).href);
let c2Clock = null;
let tokenRequests = 0;
const disabledTelegram = createTelegram({token:"",username:""});
const { createRxNorm } = await import(pathToFileURL(path.join(root, "server/features/cabinet/rxnorm.js")).href);
const { createOverpass } = await import(pathToFileURL(path.join(root, "server/features/pharmacies/overpass.js")).href);
let pharmacyLookups = 0;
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
let holdToken = false, releaseToken;
try {
  await mongoose.connect(replica.getUri(), { dbName: "dom_test" });
  await db.init();
  const app = express(),
    origins = [];
  app.use("/api/v1", createApi({ db, origins, rxnorm, overpass, openfda:labelFixture.adapter,telegram:disabledTelegram,now:()=>c2Clock?new Date(c2Clock):new Date() }));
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
    // JSDOM cannot keep a PDF in memory. The bytes are checked by the API tests.
    dom.window.URL.createObjectURL = () => "blob:synthetic-report";
    dom.window.URL.revokeObjectURL = () => {};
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
      if (String(path).endsWith("/auth/csrf")) tokenRequests += 1;
      if (holdToken && String(path).endsWith("/auth/csrf")) {
        holdToken = false;
        await new Promise((resolve) => { releaseToken = resolve; });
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
  // Opens a page through the menu, as a person would.
  async function goTo(sectionName, pageName) {
    const patientChoice = body.querySelector(".patient-choice select");
    // Earlier pages lock this while they save. Leave only when that is done.
    if (patientChoice) await waitFor(() => assert.equal(patientChoice.disabled, false), { container: body });
    const menu = getByRole(body, "navigation", { name: "Main menu" });
    const openLink = async (link) => {
      await u.click(link);
      await waitFor(() => assert.equal(link.getAttribute("aria-current"), "page"), { container: body });
    };
    await openLink(getByRole(menu, "link", { name: sectionName }));
    if (!pageName) return;
    const tabs = await findByRole(body, "navigation", { name: sectionName + " pages" });
    await openLink(getByRole(tabs, "link", { name: pageName }));
  }
  // Saved times are UTC. The pages ask for Bangladesh time, 6 hours ahead.
  const bangladesh = (value) => new Date(new Date(value).getTime() + 6 * 3600000).toISOString();
  function setMoment(label, value, container = body) {
    const local = bangladesh(value);
    fireEvent.change(getByLabelText(container, label + " date", { exact: true }), { target: { value: local.slice(0, 10) } });
    fireEvent.change(getByLabelText(container, label + " time", { exact: true }), { target: { value: local.slice(11, 16) } });
  }
  async function startPrescription() {
    await u.click(await findByRole(body, "link", { name: "Add prescription" }));
    await clickReady(await findByRole(body, "button", { name: "Type it myself" }));
  }
  async function findAccountLink(name) {
    return findByRole(body, "link", { name: new RegExp("^" + name) });
  }
  async function signOut(name) {
    await u.click(await findAccountLink(name));
    await clickReady(await findByRole(body, "button", { name: "Sign out", exact: true }));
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
    getByLabelText(body, /^Password/),
    "Synthetic-pass-123!",
  );
  await u.type(getByLabelText(body, "Your name"), "DOM owner");
  await clickReady(
    getByRole(body, "button", { name: "Create account", exact: true }),
  );
  await findAccountLink("DOM owner");
  // Logout immediately after registration must show sign-in, not registration.
  await signOut("DOM owner");
  await findByRole(body, "heading", { name: "Welcome back" });
  await waitFor(() => assert.equal(getByRole(body, "button", { name: "Sign in", exact: true }).disabled, false), { container: body });
  await u.type(getByLabelText(body, "Email", { exact: true }), "dom@example.test");
  await u.type(getByLabelText(body, "Password", { exact: true }), "Synthetic-pass-123!");
  await clickReady(getByRole(body, "button", { name: "Sign in", exact: true }));
  await findAccountLink("DOM owner");
  // Today is the first page after signing in.
  await findByRole(body, "heading", { name: "Today", exact: true });
  await goTo("Prescriptions", "Prescriptions");
  await startPrescription();
  await u.type(getByLabelText(body, "Prescription title"), "DOM prescription");
  await u.type(
    getByLabelText(body, "Medicine name", { exact: true }),
    "Demo medicine",
  );
  await u.type(
    getByLabelText(body, "Instructions, as written"),
    "Synthetic instructions",
  );
  await clickReady(getByRole(body, "button", { name: "Save draft", exact: true }));
  await findByText(body, "DOM prescription", { exact: true });
  await goTo("Medicines", "My cabinet");
  await u.click(await findByRole(body, "link", { name: "Add medicine" }));
  await clickReady(await findByRole(body, "button", { name: "Add it yourself" }));
  const manualForm = getByRole(body, "region", { name: "Add it yourself" });
  await u.type(getByLabelText(manualForm, "Medicine name", { exact: true }), "DOM cabinet");
  await clickReady(getByRole(manualForm, "button", { name: "Add to cabinet" }));
  await findByRole(body, "link", { name: /^DOM cabinet/ });
  await goTo("Care team");
  await u.click(await findByRole(body, "link", { name: "New task" }));
  await findByLabelText(body, "Assign to", { exact: true });
  await u.type(getByLabelText(body, "Task title"), "DOM task");
  await clickReady(getByRole(body, "button", { name: "Save task", exact: true }));
  await findByText(body, "DOM task", { exact: true });
  body = await mount();
  u = userEvent.setup({ document: dom.window.document });
  await findAccountLink("DOM owner");
  await goTo("Prescriptions", "Prescriptions");
  await findByText(body, "DOM prescription", { exact: true });
  await signOut("DOM owner");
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
  await findAccountLink("DOM owner");
  await goTo("Prescriptions", "Prescriptions");
  await findByText(body, "DOM prescription", { exact: true });
  // Expired authenticated sessions must return to a usable sign-in form.
  await mongoose.model("Session").updateMany({}, {
    $set: { expiresAt: new Date(0) },
  });
  await clickReady(getByRole(body, "button", { name: "Archived", exact: true }));
  await findByRole(body, "heading", { name: "Welcome back" });
  await waitFor(() => assert.equal(getByRole(body, "button", { name: "Sign in", exact: true }).disabled, false), { container: body });
  await u.type(getByLabelText(body, "Email", { exact: true }), "dom@example.test");
  await u.type(getByLabelText(body, "Password", { exact: true }), "Synthetic-pass-123!");
  await clickReady(getByRole(body, "button", { name: "Sign in", exact: true }));
  await findByText(body, "DOM prescription", { exact: true });
  await signOut("DOM owner");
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
  await u.click(await findAccountLink("DOM owner"));
  await findByRole(body, "heading", { name: "Your profile" });
  const display = getByLabelText(body, /^Your name/);
  await u.clear(display); await u.type(display, "Reviewed profile");
  await clickReady(getByRole(body, "button", { name: "Save name", exact: true }));
  await findAccountLink("Reviewed profile");
  await findByText(body, "Name saved.", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Add another patient" }));
  await u.type(getByLabelText(body, "New patient name", { exact: true }), "Second DOM patient");
  await clickReady(getByRole(body, "button", { name: "Save", exact: true }));
  await findByRole(body, "option", { name: "Second DOM patient", exact: true });
  await goTo("Prescriptions", "Prescriptions");
  await findByText(body, "DOM prescription", { exact: true });
  htmlList = true;
  await clickReady(getByRole(body, "button", { name: "Archived", exact: true }));
  await findByText(body, "The server returned an unexpected response. Please retry.");
  // A failed list must not look like an empty list.
  assert.equal(body.textContent.includes("Nothing is archived."), false);
  await clickReady(getByRole(body, "button", { name: "Try again", exact: true }));
  await findByText(body, "Nothing is archived.", { exact: true });
  assert.equal(body.textContent.includes("Try again"), false);
  await clickReady(getByRole(body, "button", { name: "In use", exact: true }));
  await findByText(body, "DOM prescription", { exact: true });
  await startPrescription();
  const titleField = getByLabelText(body, "Prescription title", { exact: true });
  await u.type(titleField, "   ");
  await u.type(getByLabelText(body, "Medicine name", { exact: true }), "Demo");
  await u.type(getByLabelText(body, "Instructions, as written", { exact: true }), "Demo instructions");
  await clickReady(getByRole(body, "button", { name: "Save draft", exact: true }));
  await waitFor(() => assert.equal(titleField.getAttribute("aria-invalid"), "true"), { container: body });
  assert.equal(dom.window.document.activeElement, titleField);
  assert.ok(titleField.getAttribute("aria-describedby"));
  holdList = true;
  await goTo("Prescriptions", "Prescriptions");
  await findByText(body, "Loading prescriptions");
  await goTo("Medicines", "My cabinet");
  await findByText(body, "DOM cabinet", { exact: true });
  releaseList();
  await waitFor(() => assert.equal(staleFinished, true), { container: body });
  assert.ok(await findAccountLink("Reviewed profile"));
  assert.equal(body.textContent.includes("DOM prescription"), false);
  await goTo("Care team");
  // Assignees are chosen by name from people with task access; "Myself" is the default.
  await u.click(await findByRole(body, "link", { name: "New task" }));
  await findByLabelText(body, "Assign to", { exact: true });
  const assigneeField = getByLabelText(body, "Assign to", { exact: true });
  assert.equal(assigneeField.tagName, "SELECT");
  assert.equal(assigneeField.options[0].textContent, "Myself");
  assert.ok([...assigneeField.options].every((o) => !/^[a-f0-9]{24}$/.test(o.textContent)));
  const currentUser = await mongoose.model("User").findOne({emailNormalized:"dom@example.test"});
  const organizer = await mongoose.model("User").create({emailNormalized:"organizer@example.test",displayName:"Organizer"});
  const shared = await mongoose.model("Patient").create({ownerUserId:organizer._id,displayName:"Shared read-only patient",timezone:"Asia/Dhaka",status:"active"});
  await mongoose.model("AccessGrant").create({patientId:shared._id,userId:currentUser._id,permissions:["task.read"]});
  await u.click(await findAccountLink("Reviewed profile"));
  // Coming back to the window shows access that someone gave in the meantime.
  dom.window.dispatchEvent(new dom.window.Event("focus"));
  await findByRole(body, "option", { name: "Shared read-only patient", exact: true });
  await u.selectOptions(getByRole(body, "combobox", { name: "Patient", exact: true }), String(shared._id));
  await goTo("Care team");
  await findByText(body, "Nothing to do.", { exact: true });
  assert.equal([...body.querySelectorAll("a")].some((a) => a.textContent === "New task"), false);
  const limitedMenu = getByRole(body, "navigation", { name: "Main menu" });
  assert.deepEqual(getAllByRole(limitedMenu, "link").map((link) => link.textContent), ["Care team"]);
  assert.equal(limitedMenu.querySelector('[aria-current="page"]').textContent, "Care team");
  // Step 21: exercise the actual editor rather than marking the create/list demo complete.
  await u.selectOptions(getByRole(body, "combobox", { name: "Patient", exact: true }), (await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await goTo("Prescriptions", "Prescriptions");
  await findByText(body, "DOM prescription", {exact:true});
  await u.click(await findByRole(body, "link", { name: /^DOM prescription/ }));
  await findByRole(body, "heading", { name: "DOM prescription", exact: true });
  // The last step lists what is missing, and cannot confirm yet.
  await clickReady(await findByRole(body, "button", { name: "Continue", exact: true }));
  await findByText(body, "Demo medicine still needs the amount each time, how often, for how long.", { exact: true });
  assert.equal(body.textContent.includes("Confirm prescription"), false);
  await u.click(getByRole(body, "link", { name: "Back to details", exact: true }));
  await u.type(await findByLabelText(body,"Amount each time",{exact:true}),"1.25");
  await u.selectOptions(getByLabelText(body,"Unit",{exact:true}),"tablet");
  await u.type(getByLabelText(body,"How often",{exact:true}),"Synthetic timing");
  await u.type(getByLabelText(body,"For how long",{exact:true}),"Synthetic duration");
  const sharedCabinetItem=await mongoose.model("CabinetItem").findOne({displayName:"DOM cabinet"});
  await findByRole(body,"option",{name:/DOM cabinet/});
  await u.selectOptions(getByLabelText(body,"In my cabinet (optional)",{exact:true}),String(sharedCabinetItem._id));
  // Confirms the open draft: every medicine must be ticked first.
  const confirmPrescription=async()=>{
    const button=await findByRole(body,"button",{name:"Confirm prescription",exact:true});
    assert.equal(button.disabled,true);
    await u.click(getByRole(body,"checkbox",{name:/^Demo medicine/}));
    await clickReady(button);
  };
  await clickReady(getByRole(body,"button",{name:"Continue",exact:true}));
  await confirmPrescription();
  await findByRole(body,"heading",{name:"Confirmed version 1",exact:true});
  await clickReady(getByRole(body,"button",{name:"Change",exact:true}));
  await clickReady(getByRole(await findByRole(body,"region",{name:"Medicine 1"}),"button",{name:/^Demo medicine/}));
  assert.equal(getByLabelText(body,"Amount each time",{exact:true}).value,"1.25");
  assert.equal(getByLabelText(body,"In my cabinet (optional)",{exact:true}).value,String(sharedCabinetItem._id));
  await u.clear(getByLabelText(body,"Amount each time",{exact:true}));
  await u.type(getByLabelText(body,"Amount each time",{exact:true}),"2");
  await clickReady(getByRole(body,"button",{name:"Save draft",exact:true}));
  await findByText(body,"Draft saved.",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Continue",exact:true}));
  // The replacement's differences appear before confirmation.
  await waitFor(()=>assert.match(getByRole(body,"region",{name:"What changes"}).textContent,/Amount each time: 1\.25 → 2/),{container:body});
  await clickReady(getByRole(body,"button",{name:"View history",exact:true}));
  await waitFor(()=>assert.match(getByRole(body,"region",{name:"Compare versions"}).textContent,/Amount each time: 1\.25 → 2/),{container:body});
  await confirmPrescription();
  await findByRole(body,"heading",{name:"Confirmed version 2",exact:true});
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findAccountLink("Reviewed profile");
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await goTo("Prescriptions", "Prescriptions");
  await u.click(await findByRole(body,"link",{name:/^DOM prescription.*Confirmed/}));
  await findByRole(body,"heading",{name:"Confirmed version 2",exact:true});
  // The history is open at the side of a confirmed prescription.
  assert.match((await findByRole(body,"region",{name:"Version 1"})).textContent,/1\.25 tablets/);
  const firstVersion=await mongoose.model("PrescriptionVersion").findOne({versionNumber:1});
  assert.equal((await mongoose.model("PrescriptionInstruction").findOne({prescriptionVersionId:firstVersion._id})).doseQuantity.toString(),"1.25");
  assert.equal(String((await mongoose.model("PrescriptionInstruction").findOne({prescriptionVersionId:firstVersion._id})).cabinetItemId),String(sharedCabinetItem._id));
  // Step 22 uses a controlled upstream fixture; the live call is verified separately.
  await goTo("Medicines", "My cabinet");
  await findByRole(body, "link", { name: /^DOM cabinet/ });
  const searchMedicine = async (text) => {
    const searchBox = await findByLabelText(body, "Search for a medicine", { exact: true });
    await u.clear(searchBox);
    await u.type(searchBox, text);
    await clickReady(getByRole(body, "button", { name: "Search", exact: true }));
  };
  // Adds the RxNorm medicine, after checking it against the package.
  const addRxNormMedicine = async (strength, form) => {
    await u.click(await findByRole(body, "link", { name: "Add medicine" }));
    await searchMedicine("demo");
    await u.click(await findByRole(body, "radio", { name: /^Acetaminophen 500 mg/ }));
    const checkPanel = await findByRole(body, "region", { name: "Check your package" });
    const strengthField = await findByLabelText(checkPanel, "Strength", { exact: true });
    await u.type(strengthField, strength);
    await u.type(getByLabelText(checkPanel, "Form", { exact: true }), form);
    const addButton = getByRole(checkPanel, "button", { name: "Add to cabinet" });
    assert.equal(addButton.disabled, true);
    await u.click(getByRole(checkPanel, "checkbox"));
    await clickReady(addButton);
    await findByText(body, "Acetaminophen 500 mg was added to your cabinet.");
  };
  await addRxNormMedicine("500 MG", "Oral Tablet");
  await u.click(await findByRole(body, "link", { name: /^Acetaminophen 500 mg/ }));
  await findByText(body, "500 MG", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Edit" }));
  // A name from RxNorm cannot be edited.
  assert.equal(body.querySelector('[name="displayName"]'), null);
  await u.clear(getByLabelText(body, "Strength", { exact: true }));
  await u.type(getByLabelText(body, "Strength", { exact: true }), "Reviewed source transcription");
  await u.type(getByLabelText(body, "Why are you changing it?"), "Synthetic correction");
  await clickReady(getByRole(body, "button", { name: "Save changes" }));
  await findByText(body, "Reviewed source transcription", { exact: true });
  // The history is open at the side of a medicine.
  await findByText(body, "Synthetic correction", { exact: true });
  await clickReady(getByRole(body, "button", { name: "More actions" }));
  await clickReady(getByRole(body, "button", { name: "Archive" }));
  await findByText(body, "Archived", { exact: true });
  await goTo("Medicines", "My cabinet");
  await u.click(await findByRole(body, "link", { name: "Add medicine" }));
  rxnormDown = true;
  await searchMedicine("outage");
  await findByText(body, "RxNorm is unavailable. Retry or add a clearly labelled manual entry.", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Add it yourself" }));
  assert.ok(getByRole(body, "region", { name: "Add it yourself" }));
  rxnormDown = false;
  await searchMedicine("no-match");
  await findByText(body, "No match for “no-match”");
  body = await mount(); u = userEvent.setup({ document: dom.window.document });
  await findAccountLink("Reviewed profile");
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await goTo("Medicines", "My cabinet");
  await clickReady(await findByRole(body, "button", { name: "Archived" }));
  await u.click(await findByRole(body, "link", { name: /^Acetaminophen 500 mg/ }));
  // The history is open at the side of a medicine.
  const historyPanel = await findByRole(body, "region", { name: "History" });
  await findByText(historyPanel, "Created", { exact: true });
  await findByText(historyPanel, "Archived", { exact: true });
  // Step 23 remains usable with Telegram disabled; this is not live Telegram evidence.
  await goTo("Care team");
  await findByText(body,"DOM task",{exact:true});
  await u.click(getByRole(body,"link",{name:/^DOM task/}));
  await findByText(body,"Not accepted",{exact:true});
  await findByText(body,"Telegram message not sent: Telegram is not set up",{exact:true});
  await u.type(getByLabelText(body,"New note",{exact:true}),"Synthetic DOM handover");
  await clickReady(getByRole(body,"button",{name:"Add note",exact:true}));
  const noteShown=async()=>findByText(await findByRole(body,"region",{name:"Handover notes",exact:true}),"Synthetic DOM handover",{exact:true,selector:"p"});
  await noteShown();
  await clickReady(getByRole(body,"button",{name:"I have seen this",exact:true}));
  await findByText(body,/^Reviewed profile saw this task at/);
  await clickReady(getByRole(body,"button",{name:"Accept task",exact:true}));
  await findByText(body,"Accepted",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Mark as done",exact:true}));
  await findByText(body,"Done",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Open again",exact:true}));
  await findByText(body,"Not accepted",{exact:true});
  await findByText(body,"Reviewed profile has not seen this task yet",{exact:true});
  await clickReady(getByRole(body,"button",{name:"More actions",exact:true}));
  await clickReady(getByRole(body,"button",{name:"Edit task",exact:true}));
  await u.clear(getByLabelText(body,"Task title",{exact:true}));await u.type(getByLabelText(body,"Task title",{exact:true}),"DOM task reviewed");
  await clickReady(getByRole(body,"button",{name:"Save task",exact:true}));
  await findByRole(body,"heading",{name:"DOM task reviewed",exact:true});
  await goTo("Care team","Telegram");
  assert.equal((await findByRole(body,"button",{name:"Connect Telegram",exact:true})).disabled,true);
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findAccountLink("Reviewed profile");
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await goTo("Care team");
  await u.click(await findByRole(body,"link",{name:/^DOM task reviewed/}));
  await noteShown();
  await findByText(body,"Reviewed profile opened this task again",{exact:true});
  // Step 25: actual production schedule editor backed by confirmed A1 + saved B1 IDs.
  const scheduleStart = new Date(); scheduleStart.setUTCDate(scheduleStart.getUTCDate()+1); scheduleStart.setUTCHours(0,0,0,0);
  const scheduleEnd = new Date(scheduleStart.getTime()+3*86400000), domPrescription = await mongoose.model("Prescription").findOne();
  const domLine = await mongoose.model("PrescriptionInstruction").findOne({prescriptionVersionId:domPrescription.currentVersionId});
  const scheduleReview = "The medicine, amount, times and dates match my prescription";
  const setDoseTime = (number, value) => fireEvent.change(getByLabelText(body, "Dose " + number, { exact: true }), { target: { value } });
  const showPlan = async () => {
    await u.click(getByRole(body, "checkbox", { name: scheduleReview }));
    await clickReady(getByRole(body, "button", { name: "See the plan" }));
    return findByRole(body, "region", { name: "Check the plan" });
  };
  const confirmSchedule = async () => {
    await clickReady(getByRole(body, "button", { name: "Confirm schedule" }));
    await findByText(body, "Schedule saved.", { exact: true });
    await findByRole(body, "region", { name: "Schedule" });
  };
  await goTo("Prescriptions", "Schedules");
  await findByText(body, "No schedules yet. Make one from a confirmed prescription.", { exact: true });
  await u.click(getByRole(body, "link", { name: "Make a schedule" }));
  await u.selectOptions(await findByLabelText(body, "Prescription", { exact: true }), String(domPrescription._id));
  // The only medicine is chosen, and what was prescribed stays visible.
  await waitFor(() => assert.equal(getByLabelText(body, "Medicine on the prescription", { exact: true }).value, String(domLine._id)), { container: body });
  assert.match(getByRole(body, "region", { name: "From your prescription" }).textContent, /2 tablets/);
  assert.equal(getByRole(body, "button", { name: "See the plan" }).disabled, true);
  setDoseTime(1, "08:00");
  setMoment("Start", scheduleStart);
  setMoment("End", scheduleEnd);
  let plan = await showPlan();
  assert.match(plan.textContent, /3 doses/);
  assert.match(plan.textContent, /8:00 AM/);
  assert.equal(await mongoose.model("Schedule").countDocuments(), 0);
  // Changing an input removes the tick, so the plan must be checked again.
  await clickReady(getByRole(body, "button", { name: "Go back" }));
  await clickReady(getByRole(body, "button", { name: "Add time" }));
  setDoseTime(2, "20:00");
  assert.equal(getByRole(body, "checkbox", { name: scheduleReview }).checked, false);
  assert.equal(getByRole(body, "button", { name: "See the plan" }).disabled, true);
  plan = await showPlan();
  assert.match(plan.textContent, /6 doses/);
  await confirmSchedule();
  assert.equal((await mongoose.model("ScheduleVersion").findOne()).effectiveFromUTC.toISOString(), scheduleStart.toISOString());
  await clickReady(getByRole(body, "button", { name: "Change" }));
  // The old times are filled in. The new dates are not.
  assert.equal((await findByLabelText(body, "Dose 2", { exact: true })).value, "20:00");
  await waitFor(() => assert.equal(getByLabelText(body, "Medicine on the prescription", { exact: true }).value, String(domLine._id)), { container: body });
  await clickReady(getByRole(body, "button", { name: "Remove dose 2" }));
  setDoseTime(1, "09:00");
  setMoment("Start", scheduleStart);
  setMoment("End", scheduleEnd);
  await showPlan();
  await confirmSchedule();
  await waitFor(() => assert.match(getByRole(body, "region", { name: "Schedule" }).textContent, /9:00 AM every day/), { container: body });
  await clickReady(getByRole(body, "button", { name: "View earlier versions" }));
  await findByText(body, "Version 1", { exact: true });
  await findByText(body, "Version 2", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Pause" }));
  let pauseDialog = await findByRole(body, "dialog", { name: "Pause this schedule?" });
  await findByText(pauseDialog, /^3 doses stop\./);
  await clickReady(getByRole(pauseDialog, "button", { name: "Pause schedule" }));
  await findByText(body, "Paused", { exact: true });
  setMoment("Resume", scheduleStart);
  await clickReady(getByRole(body, "button", { name: "Resume schedule" }));
  await findByText(body, "Active", { exact: true });
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findAccountLink("Reviewed profile");
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await goTo("Prescriptions", "Schedules");
  await u.click(await findByRole(body, "link", { name: /^Demo medicine/ }));
  await clickReady(await findByRole(body, "button", { name: "View all doses" }));
  await waitFor(() => assert.ok(getByRole(body, "region", { name: "View all doses" }).textContent.includes("Replaced")), { container: body });
  assert.equal(await mongoose.model("DoseOccurrence").countDocuments({state:"pending"}),3);
  // A rejected schedule write must lead to signing in, and must not be repeated.
  await clickReady(getByRole(body, "button", { name: "Pause" }));
  pauseDialog = await findByRole(body, "dialog", { name: "Pause this schedule?" });
  await findByText(pauseDialog, /^3 doses stop\./);
  await mongoose.model("Session").updateMany({userId:(await mongoose.model("User").findOne({emailNormalized:"dom@example.test"}))._id},{$set:{expiresAt:new Date(0)}});
  // The sign-in page may only appear with a new security token. Without one, the
  // first sign-in is refused. The token is held back here to check that.
  holdToken = true;
  await clickReady(getByRole(pauseDialog,"button",{name:"Pause schedule",exact:true}));
  await waitFor(() => assert.ok(releaseToken), { container: body });
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(queryByRole(body,"heading",{name:"Welcome back",exact:true}),null,"sign-in page shown before its token");
  releaseToken();
  await findByRole(body,"heading",{name:"Welcome back",exact:true});
  await waitFor(()=>assert.equal(getByLabelText(body,"Email",{exact:true}).matches(":disabled"),false),{container:body});
  await u.type(getByLabelText(body,"Email",{exact:true}),"dom@example.test");
  await u.type(getByLabelText(body,"Password",{exact:true}),"Synthetic-pass-123!");
  await clickReady(getByRole(body,"button",{name:"Sign in",exact:true}));
  await findAccountLink("Reviewed profile");
  assert.equal((await mongoose.model("Schedule").findOne()).status,"active");
  // Step 26: create a current B1 identity through the UI, then inspect real persisted B2 facts/notes.
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await goTo("Medicines", "My cabinet");
  await addRxNormMedicine("500 mg", "tablet");
  const b2Item = await mongoose.model("CabinetItem").findOne({ entryType: "external", status: "active" });
  await goTo("Medicines", "Label information");
  const medicinePicker = await findByLabelText(body, "Medicine", { exact: true });
  await u.selectOptions(medicinePicker, String(sharedCabinetItem._id));
  await findByText(body, "No label for this medicine", { exact: true });
  await u.selectOptions(getByLabelText(body, "Medicine", { exact: true }), String(b2Item._id));
  await u.click(await findByRole(body, "radio", { name: /^Test fixture, not a manufacturer/ }));
  await u.type(getByLabelText(body, /^My note/, { selector: "textarea" }), "Unsaved note draft");
  const labelPreview = getByRole(body, "region", { name: "Check this label" });
  assert.equal(getByRole(labelPreview, "button", { name: "Save label" }).disabled, true);
  await u.click(getByRole(labelPreview, "checkbox"));
  await clickReady(getByRole(labelPreview, "button", { name: "Save label" }));
  await findByText(body, "Label saved.", { exact: true });
  await findByRole(body, "region", { name: "Saved label" });
  // Saving a label never saves or clears the note beside it.
  assert.equal(getByLabelText(body, /^My note/, { selector: "textarea" }).value, "Unsaved note draft");
  assert.equal((await mongoose.model("MedicineCard").findOne()).personalNote, "");
  assert.ok([...body.querySelectorAll("blockquote")].some((e) => e.textContent === fixtureLabel().warnings[0]));
  const fullLabelLink = getByRole(body, "link", { name: "Read full label" });
  assert.match(fullLabelLink.href, /^https:\/\/dailymed\.nlm\.nih\.gov\//);
  const b2Source = await mongoose.model("SourceRecord").findOne({ provider: "openfda" }).lean();
  // With openFDA down, changing the label fails and the saved one stays.
  labelFixture.control.down = true;
  await clickReady(getByRole(body, "button", { name: "Label actions" }));
  await clickReady(getByRole(body, "button", { name: "Choose another label" }));
  await u.click(await findByRole(body, "radio", { name: /^Test fixture, not a manufacturer/ }));
  await u.click(getByRole(getByRole(body, "region", { name: "Check this label" }), "checkbox"));
  await clickReady(getByRole(body, "button", { name: "Save label" }));
  await findByText(body, "openFDA is unavailable. Retry later; saved evidence and notes are retained.", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Cancel" }));
  await findByRole(body, "region", { name: "Saved label" });
  const noteField = getByLabelText(body, /^My note/, { selector: "textarea" });
  await u.clear(noteField);
  await u.type(noteField, "DOM personal note <script>text only</script>");
  await clickReady(getByRole(body, "button", { name: "Save note" }));
  await findByText(body, "Note saved.", { exact: true });
  assert.deepEqual(await mongoose.model("SourceRecord").findById(b2Source._id).lean(), b2Source);
  labelFixture.control.down = false;
  body = await mount(); u = userEvent.setup({ document: dom.window.document });
  await findAccountLink("Reviewed profile");
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await goTo("Medicines", "Label information");
  await u.selectOptions(await findByLabelText(body, "Medicine", { exact: true }), String(b2Item._id));
  await waitFor(() => assert.equal(getByLabelText(body, /^My note/, { selector: "textarea" }).value, "DOM personal note <script>text only</script>"), { container: body });
  assert.equal(body.querySelectorAll("script").length, 0);
  await clickReady(getByRole(body, "button", { name: "Label actions" }));
  await clickReady(getByRole(body, "button", { name: "Remove label" }));
  await clickReady(getByRole(await findByRole(body, "dialog"), "button", { name: "Remove label" }));
  await findByText(body, "Label removed. Your note is still here.", { exact: true });
  assert.equal(getByLabelText(body, /^My note/, { selector: "textarea" }).value, "DOM personal note <script>text only</script>");
  assert.ok(await mongoose.model("SourceRecord").findById(b2Source._id));
  // Step 27 consumes the actual persisted A2 course; advance only this test server's clock.
  c2Clock = new Date(scheduleStart.getTime()+2*86400000+3*3600000+5*60000);
  // The session has expired by now, so opening a page leads to signing in. All
  // requests of that page are refused, but they must share one new token: with
  // two, the cookie of one and the token of the other do not match.
  tokenRequests = 0;
  await u.click(getByRole(getByRole(body, "navigation", { name: "Main menu" }), "link", { name: "Today" }));
  await findByRole(body,"heading",{name:"Welcome back",exact:true});
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(tokenRequests, 1, "An expired session must ask for one new token.");
  await u.type(getByLabelText(body,"Email",{exact:true}),"dom@example.test");await u.type(getByLabelText(body,"Password",{exact:true}),"Synthetic-pass-123!");
  await clickReady(getByRole(body,"button",{name:"Sign in",exact:true}));await findAccountLink("Reviewed profile");
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await goTo("Today", "Doses");
  const currentEvents=await mongoose.model("DoseOccurrence").find({state:"pending"}).sort({dueAtUTC:1}).lean();
  const setDoseDate=async value=>{fireEvent.change(await findByLabelText(body,"Day",{exact:true}),{target:{value}});};
  const rowFor=async d=>{await waitFor(()=>assert.ok(body.querySelector(`[data-testid="dose-${d._id}"]`),"Missing C2 row; date="+getByLabelText(body,"Day",{exact:true}).value+"; view="+body.textContent.slice(-5000)),{container:body});return body.querySelector(`[data-testid="dose-${d._id}"]`);};
  await setDoseDate(scheduleStart.toISOString().slice(0,10));
  let row=await rowFor(currentEvents[0]);
  await clickReady(getByRole(row,"button",{name:"More actions",exact:true}));
  await clickReady(getByRole(row,"button",{name:"Remind again in 10 minutes",exact:true}));
  await findByText(body,"Reminder moved 10 minutes. The dose time stays the same.",{exact:true});
  assert.equal((await mongoose.model("DoseOccurrence").findById(currentEvents[0]._id)).dueAtUTC.toISOString(),currentEvents[0].dueAtUTC.toISOString());
  const doseState=async(d,state)=>waitFor(async()=>assert.equal((await mongoose.model("DoseOccurrence").findById(d._id)).state,state),{container:body});
  const openDetails=async d=>{const found=await rowFor(d);await clickReady(getByRole(found,"button",{name:/^Details of/}));return found;};
  await waitFor(()=>assert.ok(!body.querySelector(`[data-testid="dose-${currentEvents[0]._id}"] [aria-label="More actions"]`)),{container:body});
  row=await rowFor(currentEvents[0]);await clickReady(getByRole(row,"button",{name:"Taken",exact:true}));
  await findByText(body,"Marked as taken.",{exact:true});await doseState(currentEvents[0],"taken");
  await waitFor(()=>assert.ok(getByRole(body,"region",{name:"Done",exact:true}).querySelector(`[data-testid="dose-${currentEvents[0]._id}"]`)),{container:body});
  row=await openDetails(currentEvents[0]);
  await clickReady(await findByRole(row,"button",{name:"Change this record",exact:true}));
  await u.click(getByRole(row,"radio",{name:"It was skipped",exact:true}));
  await u.type(getByLabelText(row,"Why?",{exact:true}),"Synthetic DOM correction");
  await clickReady(getByRole(row,"button",{name:"Save change",exact:true}));
  await findByText(body,"Why: Synthetic DOM correction",{exact:true});
  const dayTwo=new Date(scheduleStart.getTime()+86400000).toISOString().slice(0,10);await setDoseDate(dayTwo);row=await rowFor(currentEvents[1]);
  await clickReady(getByRole(row,"button",{name:"Taken",exact:true}));await doseState(currentEvents[1],"taken");
  // Without Telegram the button cannot work. The owner may have agreed earlier.
  assert.equal(getByRole(body,"button",{name:"Turn on reminders",exact:true}).disabled,true);
  const reminderPatient=await mongoose.model("Patient").findOne({displayName:"DOM owner"});
  await db.insert("DoseReminderSettings",{patientId:reminderPatient._id,ownerUserId:reminderPatient.ownerUserId,enabled:true,consentedAt:new Date(c2Clock)});
  const c2Worker=createDoseWorker({db,telegram:disabledTelegram,now:()=>new Date(c2Clock)});await c2Worker.queueDue();
  assert.equal(await mongoose.model("DoseReminderJob").countDocuments({status:"disabled"}),1);
  body=await mount();u=userEvent.setup({document:dom.window.document});await findAccountLink("Reviewed profile");
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await goTo("Today", "Doses");
  await setDoseDate(new Date(scheduleStart.getTime()+2*86400000).toISOString().slice(0,10));row=await openDetails(currentEvents[2]);
  await findByText(row,"Reminder not sent: Telegram is not set up",{exact:true});assert.equal((await mongoose.model("DoseOccurrence").findById(currentEvents[2]._id)).state,"pending");
  assert.equal(await mongoose.model("DoseAction").countDocuments(),4);assert.equal(await mongoose.model("DoseReminderAttempt").countDocuments(),0);
  await goTo("Refills", "Stock");
  assert.equal(String(currentEvents[1].cabinetItemId), String(sharedCabinetItem._id));
  await u.click(await findByRole(body, "link", { name: /^DOM cabinet.*Not counted yet/ }));
  await u.type(await findByLabelText(body, "Amount now", { exact: true }), "3");
  await u.selectOptions(getByLabelText(body, "Unit", { exact: true }), "tablet");
  await u.type(getByLabelText(body, "Warn me when this much is left", { exact: true }), "1");
  await clickReady(getByRole(body, "button", { name: "Save count" }));
  await findByText(body, "3 tablets left", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Subtract" }));
  await findByText(body, "1 tablet left", { exact: true });
  await goTo("Refills", "Refill lists");
  await clickReady(await findByRole(body, "button", { name: "New list from low stock" }));
  await findByRole(body, "region", { name: /^List of/ });
  await goTo("Refills", "Pharmacies");
  await clickReady(await findByRole(body, "button", { name: "Use my location" }));
  await findByText(body, "Your location is not available. Enter a place below.", { exact: true });
  assert.equal(pharmacyLookups, 0);
  await u.type(getByLabelText(body, "Latitude", { exact: true }), "23.7465");
  await u.type(getByLabelText(body, "Longitude", { exact: true }), "90.376");
  await clickReady(getByRole(body, "button", { name: "Search", exact: true }));
  const pharmacyCard = await findByRole(body, "region", { name: "Synthetic DOM pharmacy" });
  // Closed, a card shows only the name and the distance.
  assert.equal(pharmacyCard.textContent.includes("Synthetic contact"), false);
  await u.click(getByRole(pharmacyCard, "button", { name: /^Synthetic DOM pharmacy/ }));
  await findByText(pharmacyCard, "Synthetic contact", { exact: true });
  await clickReady(getByRole(pharmacyCard, "button", { name: "Set as preferred" }));
  await findByText(body, "Synthetic DOM pharmacy is your preferred pharmacy.", { exact: true });
  await findByRole(body, "region", { name: "Preferred pharmacy" });
  assert.equal(pharmacyLookups, 1);
  await goTo("Refills", "Refill lists");
  const refillChecklist = await mongoose.model("RefillList").findOne({ status: "open" });
  const refillCard = await findByRole(body, "region", { name: /^List of/ });
  await clickReady(getByRole(refillCard, "button", { name: "Ask someone to collect" }));
  await u.selectOptions(await findByLabelText(refillCard, "Who collects it?", { exact: true }), String(currentUser._id));
  assert.equal(getByLabelText(refillCard, "Where?", { exact: true }).value, "preferred");
  await clickReady(getByRole(refillCard, "button", { name: "Create task" }));
  await findByText(refillCard, "Someone is collecting it", { exact: true });
  const collectionTask = await mongoose.model("Task").findOne({ refillListId: refillChecklist._id });
  assert.equal(collectionTask.pharmacySnapshot.name, "Synthetic DOM pharmacy");
  assert.equal(getByRole(refillCard, "button", { name: "Finish list" }).disabled, true);
  await u.click(getByRole(refillCard, "checkbox", { name: "DOM cabinet" }));
  await clickReady(getByRole(refillCard, "button", { name: "Finish list" }));
  await findByText(body, "List finished. Add what you bought to the stock.", { exact: true });
  await clickReady(getByRole(body, "button", { name: "Finished" }));
  await findByRole(body, "region", { name: /^List of/ });
  // Finishing a list does not change the stock.
  await goTo("Refills", "Stock");
  await findByText(body, "1 tablet left", { exact: true });
  await goTo("Care team");
  await u.click(await findByRole(body, "link", { name: /^Collect a refill/ }));
  await findByRole(body, "heading", { name: "Where to collect", exact: true });
  await findByText(body, "Synthetic DOM pharmacy", { exact: true });
  await findByRole(body, "link", { name: "Open map", exact: true });
  await goTo("Today", "Doses");
  getByRole(await findByRole(body, "region", { name: "Next steps" }), "link", { name: /^DOM cabinet is running low/ });
  await setDoseDate(dayTwo);
  row = await openDetails(currentEvents[1]);
  await findByText(row, "Subtracted from the stock.", { exact: true });
  await goTo("Medicines", "Ingredient check");
  await u.click(await findByRole(body, "checkbox", { name: /^Acetaminophen 500 mg/ }));
  await u.click(getByRole(body, "checkbox", { name: /^DOM cabinet/ }));
  await clickReady(getByRole(body, "button", { name: "Compare 2 medicines" }));
  // Only the RxNorm medicine has ingredients to confirm. The box starts empty.
  const confirmButton = await findByRole(body, "button", { name: "Confirm and compare" });
  assert.equal(confirmButton.disabled, true);
  const confirmPanel = getByRole(body, "region", { name: "Check the ingredients" });
  assert.equal(getAllByRole(confirmPanel, "checkbox").length, 1);
  await u.click(getByRole(confirmPanel, "checkbox"));
  await clickReady(confirmButton);
  const resultPanel = await findByRole(body, "region", { name: "Result" });
  await findByText(resultPanel, "Not enough information", { exact: true });
  assert.equal(await mongoose.model("IngredientConfirmation").countDocuments(), 1);
  await u.type(getByLabelText(body, "Note (optional)"), "Synthetic B3 follow-up note");
  await clickReady(getByRole(body, "button", { name: "Mark as reviewed" }));
  await findByText(body, "Synthetic B3 follow-up note", { exact: true });
  body = await mount(); u = userEvent.setup({ document: dom.window.document });
  await findAccountLink("Reviewed profile");
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await goTo("Medicines", "Ingredient check");
  const recentChecks = await findByRole(body, "region", { name: "Recent checks" });
  await u.click(getByRole(recentChecks, "link", { name: /^Not enough information/ }));
  await findByText(body, "Synthetic B3 follow-up note", { exact: true });
  await u.click(getByRole(body, "link", { name: "See all checks" }));
  await findByRole(body, "heading", { name: "All checks" });
  await clickReady(getByRole(body, "button", { name: "Same ingredient" }));
  await findByText(body, "No checks to show.", { exact: true });
  // Step 33 uses a controlled saved label, preserving exact text in the UI.
  const eduCard=await mongoose.model("MedicineCard").findOne();
  const eduItem=await db.findOne("CabinetItem",{_id:eduCard.cabinetItemId});
  const eduIdentity=await db.findOne("SourceRecord",{_id:eduItem.sourceRecordId});
  const eduSource=await db.insert("SourceRecord",{provider:"openfda",sourceUrl:"https://api.fda.gov/drug/label.json",retrievedAt:new Date(),sourceVersion:"synthetic-1",snapshot:{rxcui:eduIdentity.externalId}});
  await db.update("MedicineCard",{_id:eduCard._id},{availability:"available",sourceRecordId:eduSource._id,itemSnapshot:{revision:eduItem.revision,rxcui:eduIdentity.externalId},selectedPassages:[{key:"warnings",index:0,text:"Synthetic educational excerpt <script>untrusted()</script>"}]});
  await goTo("Medicines", "Ask");
  // No AI key is set here, so Ask shows exact label text.
  await findByText(body, /^AI answers are not set up yet/);
  await findByRole(body, "checkbox", { name: /^Acetaminophen 500 mg/ });
  await clickReady(getByRole(body, "button", { name: "What warnings are on the labels?" }));
  await findByRole(body, "region", { name: "Answer" });
  await findByText(body, "Synthetic educational excerpt <script>untrusted()</script>", { exact: true });
  assert.equal(body.querySelectorAll("blockquote script").length, 0);
  await clickReady(getByRole(body, "button", { name: "Helpful", exact: true }));
  await findByText(body, "Thank you for your feedback.", { exact: true });
  body = await mount(); u = userEvent.setup({ document: dom.window.document });
  await findAccountLink("Reviewed profile");
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),(await mongoose.model("Patient").findOne({displayName:"DOM owner"}))._id.toString());
  await goTo("Medicines", "Ask");
  await u.click(await findByRole(body, "link", { name: "What warnings are on the labels?" }));
  await waitFor(() => assert.equal(getByRole(body, "button", { name: "Helpful", exact: true }).getAttribute("aria-pressed"), "true"), { container: body });
  await clickReady(getByRole(body, "button", { name: "Answer actions" }));
  await clickReady(getByRole(body, "button", { name: "Delete question" }));
  await clickReady(getByRole(await findByRole(body, "dialog"), "button", { name: "Delete question" }));
  await findByText(body, "Question deleted.", { exact: true });
  await waitFor(() => assert.equal(!!body.querySelector('[aria-label="Answer"]'), false), { container: body });
  assert.equal((await mongoose.model("EducationalAnswer").findOne()).question, "");
  // Step 34 owner configuration -> persisted worker escalation -> ack/resolve.
  const followupPatient=await mongoose.model("Patient").findOne({displayName:"DOM owner"});
  await db.insert("AccessGrant",{patientId:followupPatient._id,userId:organizer._id,permissions:["dose.read","dose.record","task.read","task.write"],revokedAt:null});
  await goTo("Today", "Missed doses");
  await clickReady(await findByRole(body,"button",{name:"Set up",exact:true}));
  await u.click(getByRole(body,"checkbox",{name:"Ask a caregiver to check",exact:true}));
  await u.selectOptions(getByLabelText(body,"Who checks?",{exact:true}),String(organizer._id));
  const delayField=getByLabelText(body,"Minutes to wait after the dose time",{exact:true});
  await u.clear(delayField);await u.type(delayField,"10");
  await u.click(getByRole(body,"checkbox",{name:/^I agree that this caregiver/}));
  await clickReady(getByRole(body,"button",{name:"Save settings",exact:true}));
  await waitFor(async()=>assert.equal((await mongoose.model("FollowupSettings").findOne()).enabled,true),{container:body});
  c2Clock=new Date(new Date(currentEvents.at(-1).dueAtUTC).getTime()+20*60000);
  const {createMissedDoseWorker}=await import(pathToFileURL(path.join(root,"server/features/missed-doses/find-missed-doses.js")).href);
  await createMissedDoseWorker({db,telegram:disabledTelegram,now:()=>new Date(c2Clock)}).queueDue();
  await goTo("Today","Doses");await goTo("Today","Missed doses");
  await u.click((await waitFor(()=>getAllByRole(body,"link",{name:/Needs follow-up$/}),{container:body}))[0]);
  await findByText(body,"No one has confirmed this dose.",{exact:true});
  await clickReady(getByRole(body,"button",{name:"I have seen this",exact:true}));
  await findByText(body,/^Seen by Reviewed profile/);
  await u.selectOptions(getByLabelText(body,"What happened?",{exact:true}),"unable_to_contact");
  await u.type(getByLabelText(body,"Note (optional)",{exact:true}),"Synthetic C3 follow-up note");
  await clickReady(getByRole(body,"button",{name:"Save result",exact:true}));
  await findByText(body,"Note: Synthetic C3 follow-up note",{exact:true});
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findAccountLink("Reviewed profile");
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),String(followupPatient._id));
  await goTo("Today", "Missed doses");
  await u.click(await findByRole(body,"link",{name:/Resolved$/}));
  await findByText(body,"Note: Synthetic C3 follow-up note",{exact:true});
  // Step 35 analytics and health notes share the frozen PDF projection.
  await goTo("Reports");
  const reportFrom=new Date(new Date(currentEvents[0].dueAtUTC).getTime()-86400000).toISOString();
  const reportTo=new Date(c2Clock.getTime()+86400000).toISOString();
  setMoment("From",reportFrom);
  setMoment("To",reportTo);
  await clickReady(await findByRole(body,"button",{name:"Add note",exact:true}));
  await u.type(getByLabelText(body,"Note",{exact:true}),"Synthetic C4 visit discussion");
  setMoment("Note",c2Clock);
  await clickReady(getByRole(body,"button",{name:"Save note",exact:true}));
  await findByText(body,"Synthetic C4 visit discussion",{exact:true});
  await clickReady(getByRole(body,"button",{name:"Create PDF",exact:true}));
  await findByRole(body,"region",{name:"Visit report",exact:true});
  const reportSnapshot=(await mongoose.model("ReportExport").findOne()).snapshot;
  // The chart has the same counts as the PDF, and shows them only once.
  getByRole(body,"img",{name:`Doses: Taken ${reportSnapshot.taken}, Skipped ${reportSnapshot.skipped}, Not confirmed ${reportSnapshot.overdueUnconfirmed}, Waiting ${reportSnapshot.pending}`});
  body=await mount();u=userEvent.setup({document:dom.window.document});
  await findAccountLink("Reviewed profile");
  await u.selectOptions(getByRole(body,"combobox",{name:"Patient",exact:true}),String(followupPatient._id));
  await goTo("Reports");
  await clickReady(await findByRole(body,"button",{name:/Made /}));
  await findByRole(body,"region",{name:"Visit report",exact:true});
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
