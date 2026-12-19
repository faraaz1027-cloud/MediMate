import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import fs from "node:fs";
import mongoose from "mongoose";
import {createHttpApp} from "../http-app.js";
import {runtimeConfig} from "../runtime-config.js";
import {db} from "../core/database.js";
import {createRxNorm} from "../features/cabinet/rxnorm.js";
import {createOverpass} from "../features/pharmacies/overpass.js";
import {createTaskWorker} from "../features/tasks/messages.js";
import {createMissedDoseWorker} from "../features/missed-doses/find-missed-doses.js";
import {handleTelegramUpdate} from "../features/tasks/telegram-links.js";
import {openFDAFixture,fixtureLabel} from "../../verification/step26/fixture.mjs";
import {expectStatus as ok,syntheticPassword} from "../../verification/step27/fixture.mjs";

test("Step 37 one-patient complete scenario with independent linked caregiver/contact and restart",{timeout:90000},async t=>{
  const dbName="complete_"+randomUUID().replaceAll("-","");
  await mongoose.connect(process.env.MONGODB_TEST_URI,{dbName});await db.init();
  let clock=new Date("2026-11-21T00:00:00Z"),server,base,updateId=100;
  const checks=[],exchanges=[],sends=[];
  const telegram={enabled:true,username:"MediMateSyntheticBot",sendTaskNotice:async()=>{sends.push("task");return {messageId:String(sends.length)};}};
  const rxnorm=createRxNorm({spacingMs:0,fetchImpl:async url=>{
    const externalId=/rxcui\/(\d+)/.exec(url)[1];
    if(url.includes("properties.json"))return Response.json({properties:{rxcui:externalId,name:externalId==="198440"?"Synthetic primary product 500 MG Oral Tablet":"Synthetic combination product",tty:"SCD",suppress:"N"}});
    return Response.json({relatedGroup:{rxcui:null,conceptGroup:[{tty:"IN",conceptProperties:(externalId==="198440"?["161"]:["161","5489"]).map(rxcui=>({rxcui,name:rxcui==="161"?"acetaminophen":"hydrocodone",tty:"IN",suppress:"N"}))}]}});
  }});
  const labels=openFDAFixture();
  const places=amenity=>createOverpass({spacingMs:0,fetchImpl:async()=>Response.json({elements:[{type:"node",id:amenity==="pharmacy"?701:702,lat:23.7465,lon:90.376,tags:{amenity,name:"Synthetic scenario "+amenity,phone:"+8801700000000"}}]})});
  const services={rxnorm,openfda:labels.adapter,overpass:places("pharmacy"),telegram,now:()=>new Date(clock)};
  async function start(){const app=createHttpApp({db,config:runtimeConfig({NODE_ENV:"test",SERVE_CLIENT:"true"}),readiness:async()=>true,services});server=app.finish().listen(0,"127.0.0.1");await new Promise(r=>server.once("listening",r));base=`http://127.0.0.1:${server.address().port}/api/v1`;}
  await start();t.after(async()=>{if(server)await new Promise(r=>server.close(r));await mongoose.connection.dropDatabase();await mongoose.disconnect();});
  function client(){let cookie="",csrf="";return {async raw(path){const r=await fetch(base+path,{headers:{Cookie:cookie}});exchanges.push({method:"GET",path,status:r.status,response:"PDF bytes"});return r;},async call(method,path,body,key=randomUUID()){
    const r=await fetch(base+path,{method,headers:{"Content-Type":"application/json",Cookie:cookie,"X-CSRF-Token":csrf,"Idempotency-Key":key},body:body===undefined?undefined:JSON.stringify(body)});
    if(r.headers.get("set-cookie"))cookie=r.headers.get("set-cookie").split(";")[0];const b=await r.json();if(b.data?.csrfToken)csrf=b.data.csrfToken;exchanges.push({method,path,status:r.status});return {status:r.status,body:b};
  }};}
  async function register(c,role){ok(await c.call("GET","/auth/csrf"));return ok(await c.call("POST","/auth/register",{email:`complete-${role}@example.test`,password:syntheticPassword,displayName:`Synthetic Step 37 ${role}`}),201);}
  const owner=client(),caregiver=client(),contact=client(),a=await register(owner,"owner"),b=await register(caregiver,"caregiver"),c=await register(contact,"contact"),p="/patients/"+a.patientId;
  const routes={A1:/\/prescriptions/,B1:/\/cabinet-items$/,B2:/label-candidates|information-card/,A2:/schedule/,C2:/\/doses\/.*actions/,A3:/inventory-settings|stock-|refill-lists/,A4:/pharmac|collection-task/,C1:/\/tasks\//,C3:/followup/,B3:/ingredient/,B4:/educational-answers/,C4:/report-exports|health-notes|analytics/};
  const record=(feature,input,expected,actual,records)=>checks.push({feature,input,expected,actual,records,passed:true,evidence:"docs/evidence/step37-exchanges.json",requestIndexes:exchanges.flatMap((x,i)=>(routes[feature]?.test(x.path)||feature==="Restart/persistence"&&i>=restartExchangeStart)?[i]:[])});
  let restartExchangeStart=Infinity;
  async function link(account,chatId){
    const issued=ok(await account.call("POST","/me/channel-link-challenges",{provider:"telegram"}),201);
    const code=new URL(issued.challengeUrl).searchParams.get("start");
    await handleTelegramUpdate(db,{update_id:++updateId,message:{message_id:updateId,chat:{id:chatId,type:"private"},from:{id:chatId,is_bot:false},text:"/start "+code}},()=>new Date(clock));
    const proposed=ok(await account.call("GET","/me/channel-links")).challenges.find(x=>x.id===issued.id);
    assert.equal(proposed.status,"proposed");
    ok(await account.call("POST",`/me/channel-link-challenges/${proposed.id}/confirm`,{expectedRevision:proposed.revision,consent:true}));
    assert.equal(ok(await account.call("GET","/me/channel-links")).links.length,1);
  }
  ok(await owner.call("POST",p+"/access-grants",{userId:b.user.id,permissions:["cabinet.read","dose.read","dose.record","stock.read","task.read","task.write","report.read"]}),201);
  await link(caregiver,900001);await link(contact,900002);
  assert.equal((await fetch(base.replace(/\/api\/v1$/,"")+"/")).status,200);
  const line={lineNumber:1,medicineText:"Synthetic primary product",strengthText:"500 mg",instructionsText:"Synthetic demonstration only; no medical directions",doseQuantity:"1",doseUnit:"tablet",frequencyText:"Synthetic ten-minute interval",durationText:"Synthetic two-hour course",clarificationRequired:false};
  const draft=ok(await owner.call("POST",p+"/prescriptions",{title:"Synthetic Step 37 source",instructions:[line]}),201);
  const medicine=ok(await owner.call("POST",p+"/cabinet-items",{entryType:"external",externalId:"198440",reviewed:true,strengthText:"500 mg",form:"tablet"}),201);
  const combination=ok(await owner.call("POST",p+"/cabinet-items",{entryType:"external",externalId:"857004",reviewed:true}),201),item=p+"/cabinet-items/"+medicine.id;
  const edited=ok(await owner.call("PATCH",`${p}/prescriptions/${draft.prescription.id}/versions/${draft.draftVersion.id}`,{expectedRevision:0,instructions:[{...line,cabinetItemId:medicine.id,medicineText:medicine.displayName}],reviewCorrections:"Linked the reviewed saved medicine"}));
  const confirmed=ok(await owner.call("POST",`${p}/prescriptions/${draft.prescription.id}/versions/${draft.draftVersion.id}/confirm`,{expectedRevision:edited.draftVersion.revision,reviewed:true}));
  assert.equal(confirmed.currentVersion.instructions[0].cabinetItemId,medicine.id);
  record("A1",{draftInstructions:1,reviewed:true},"Confirmed immutable source linked to the reviewed cabinet item",{status:confirmed.currentVersion.status,instructions:confirmed.currentVersion.instructions.length},{prescriptionId:draft.prescription.id,versionId:confirmed.currentVersion.id,cabinetItemId:medicine.id});
  record("B1",{externalIds:["198440","857004"]},"Two explicit saved identities, one shared with A1/A2",{entryType:medicine.entryType,sourceRecordId:medicine.sourceRecordId},{cabinetItemId:medicine.id,combinationItemId:combination.id});
  const candidate=ok(await owner.call("GET",item+"/label-candidates")).candidates[0];
  const card=ok(await owner.call("PUT",item+"/information-card",{expectedRevision:null,expectedCabinetRevision:medicine.revision,selectedLabelId:candidate.labelId,expectedContentHash:candidate.contentHash,applicabilityConfirmed:true}));
  for(const passage of card.selectedPassages)assert.equal(passage.text,fixtureLabel()[passage.key][passage.index]);
  record("B2",{labelId:candidate.labelId,applicabilityConfirmed:true},"Original source passages retained exactly",{passages:card.selectedPassages.length,sourceHash:card.source.contentHash},{cardId:card.id,sourceRecordId:card.source.id});
  const startAt=new Date(clock.getTime()+60000),endAt=new Date(startAt.getTime()+120*60000);
  const preview=ok(await owner.call("POST",p+"/schedule-previews",{prescriptionInstructionId:confirmed.currentVersion.instructions[0].id,cabinetItemId:medicine.id,timingMode:"interval",timezone:"Asia/Dhaka",doseQuantity:"1",doseUnit:"tablet",effectiveFromUTC:startAt.toISOString(),endAtUTC:endAt.toISOString(),intervalMinutes:10,anchorAtUTC:startAt.toISOString(),reviewedAgainstSource:true}));
  const schedule=ok(await owner.call("POST",p+"/schedules",{previewToken:preview.previewToken,confirmed:true}),201);
  const doses=ok(await owner.call("GET",`${p}/schedules/${schedule.schedule.id}/occurrences?view=history&limit=100`));assert.equal(doses.length,12);
  record("A2",{intervalMinutes:10,courseMinutes:120,timezone:"Asia/Dhaka"},"12 persisted occurrences from the confirmed source",{occurrences:doses.length,sourceCabinetItemId:schedule.version.sourceSnapshot.cabinetItemId},{scheduleId:schedule.schedule.id,doseIds:doses.map(x=>x.id)});
  // Establish the known pre-dose stock baseline before any intake is recorded.
  const settings=ok(await owner.call("PUT",item+"/inventory-settings",{expectedRevision:null,stockUnit:"tablet",lowStockThreshold:"1"}));
  ok(await owner.call("POST",item+"/stock-transactions",{expectedRevision:settings.revision,reason:"opening",delta:"2",unit:"tablet"}),201);
  clock=new Date(startAt.getTime()+15*60000);
  for(const [dose,action] of [[doses[0],"taken"],[doses[1],"skipped"]]){const key=randomUUID(),body={expectedRevision:0,action,clientRequestId:key};const saved=ok(await caregiver.call("POST",`${p}/doses/${dose.id}/actions`,body,key));assert.equal(saved.dose.state,action);if(action==="taken"){assert.equal(saved.stockSyncStatus,"applied");assert.equal(ok(await caregiver.call("POST",`${p}/doses/${dose.id}/actions`,body,key)).actionId,saved.actionId);}}
  assert.equal((await db.findOne("DoseOccurrence",{_id:doses[2].id})).state,"pending");
  assert.equal(await db.count("DoseAction",{patientId:a.patientId}),2);
  record("C2",{first:"taken",second:"skipped",actor:"caregiver"},"Two actions; remaining silence stays pending",{doseActions:await db.count("DoseAction",{patientId:a.patientId}),thirdState:(await db.findOne("DoseOccurrence",{_id:doses[2].id})).state},{firstDoseId:doses[0].id,secondDoseId:doses[1].id});
  let stock=ok(await owner.call("GET",item+"/stock"));assert.equal(stock.balance,"1");assert.equal(await db.count("StockTransaction",{patientId:a.patientId,reason:"dose_deduction"}),1);
  let checklist=ok(await owner.call("POST",p+"/refill-lists",{fromLowStock:true}),201);
  const listing=ok(await owner.call("GET",p+"/pharmacies?latitude=23.7465&longitude=90.376&radiusMeters=1000")).listings[0];
  const pharmacy=ok(await owner.call("POST",p+"/pharmacy-preferences",{externalPlaceKey:listing.externalPlaceKey,selectionToken:listing.selectionToken,expectedRevision:null}),201);
  const collection=ok(await owner.call("POST",`${p}/refill-lists/${checklist.id}/collection-task`,{expectedRevision:checklist.revision,assigneeUserId:b.user.id,pharmacyPreferenceId:pharmacy.id,expectedPharmacyRevision:pharmacy.revision}),201);
  assert.equal(collection.task.refillListId,checklist.id);assert.equal(collection.task.pharmacySnapshot.name,"Synthetic scenario pharmacy");
  record("A4",{area:"Public synthetic Dhaka-area fixture",includeSavedPharmacy:true},"Saved listing retained in the checklist-linked task",{pharmacyName:collection.task.pharmacySnapshot.name,refillListId:collection.task.refillListId},{pharmacyPreferenceId:pharmacy.id,taskId:collection.task.id,refillListId:checklist.id});
  await createTaskWorker({db,telegram,now:()=>new Date(clock)}).deliverOne();
  assert.equal(sends.filter(x=>x==="task").length,1);
  let task=ok(await caregiver.call("GET",`${p}/tasks/${collection.task.id}`));
  task=ok(await caregiver.call("POST",`${p}/tasks/${task.id}/acknowledgements`,{expectedRevision:task.revision}));
  for(const action of ["accept","complete"])task=ok(await caregiver.call("POST",`${p}/tasks/${task.id}/transitions`,{expectedRevision:task.revision,action}));assert.equal(task.status,"completed");
  record("C1",{assignee:"authorized linked caregiver",acknowledged:true},"Separate task acknowledgement and completion persist",{status:task.status,acknowledged:!!task.acknowledgedAt,controlledTaskNotices:sends.filter(x=>x==="task").length},{taskId:task.id});
  checklist=ok(await owner.call("GET",p+"/refill-lists")).find(x=>x.id===checklist.id);
  checklist=ok(await owner.call("PATCH",`${p}/refill-lists/${checklist.id}/items/${checklist.items[0].id}`,{expectedRevision:checklist.revision,state:"collected"}));
  ok(await owner.call("POST",`${p}/refill-lists/${checklist.id}/complete`,{expectedRevision:checklist.revision}));assert.equal(ok(await owner.call("GET",item+"/stock")).balance,"1");
  stock=ok(await owner.call("GET",item+"/stock"));ok(await owner.call("POST",item+"/stock-transactions",{expectedRevision:stock.revision,reason:"refill",delta:"5",unit:"tablet"}),201);
  assert.equal(ok(await owner.call("GET",item+"/stock")).balance,"6");
  record("A3",{opening:"2",oneDeduction:"-1",actualRefill:"5"},"Exactly one debit; checklist completion does not change stock; balance 6",{deductions:await db.count("StockTransaction",{patientId:a.patientId,reason:"dose_deduction"}),balance:ok(await owner.call("GET",item+"/stock")).balance},{cabinetItemId:medicine.id,refillListId:checklist.id});
  ok(await owner.call("PUT",p+"/followup-settings",{expectedRevision:null,enabled:true,delayMinutes:10,caregiverUserId:b.user.id,consent:true}));
  clock=new Date(startAt.getTime()+30*60000);
  const followWorker=createMissedDoseWorker({db,telegram,now:()=>new Date(clock)});await followWorker.queueDue();await followWorker.deliverOne();
  let follow=ok(await caregiver.call("GET",p+"/followups")).followups[0];assert.equal(follow.occurrenceId,doses[2].id);
  follow=ok(await caregiver.call("POST",`${p}/followups/${follow.id}/acknowledge`,{expectedRevision:follow.revision}));
  follow=ok(await caregiver.call("POST",`${p}/followups/${follow.id}/resolve`,{expectedRevision:follow.revision,outcome:"unable_to_contact",note:"Synthetic follow-up outcome; no intake inferred"}));
  assert.equal((await db.findOne("DoseOccurrence",{_id:doses[2].id})).state,"pending");
  assert.equal(await db.count("DoseFollowup",{patientId:a.patientId}),1);assert.equal(sends.filter(x=>x==="task").length,2);
  record("C3",{delayMinutes:10,unansweredDose:doses[2].id},"One escalation; resolving contact attempt never records skipped/taken",{followups:await db.count("DoseFollowup",{patientId:a.patientId}),status:follow.status,doseState:(await db.findOne("DoseOccurrence",{_id:doses[2].id})).state},{followupId:follow.id,taskId:follow.taskId});
  for(const m of [medicine,combination]){const path=p+"/cabinet-items/"+m.id,candidate=ok(await owner.call("GET",path+"/ingredient-candidates"));ok(await owner.call("PUT",path+"/ingredient-confirmation",{expectedRevision:candidate.confirmationRevision,expectedCabinetRevision:candidate.cabinetItem.revision,expectedContentHash:candidate.contentHash,reviewed:true}));}
  const ingredients=ok(await owner.call("POST",p+"/ingredient-reviews",{cabinetItemIds:[medicine.id,combination.id]}),201);assert.equal(ingredients.result,"overlap");assert.equal(ingredients.overlaps[0].externalId,"161");
  ok(await owner.call("POST",`${p}/ingredient-reviews/${ingredients.id}/acknowledge`,{expectedRevision:ingredients.revision,note:"Synthetic comparison reviewed"}));
  assert.equal(ingredients.ingredientSnapshots[1].ingredients.length,2);
  record("B3",{selectedItems:2,completeCombination:true},"Shared canonical ingredient 161; all combination ingredients retained",{result:ingredients.result,overlapId:ingredients.overlaps[0].externalId,combinationIngredients:ingredients.ingredientSnapshots[1].ingredients.length},{reviewId:ingredients.id});
  const educational=ok(await owner.call("POST",p+"/educational-answers",{cabinetItemId:medicine.id,question:"What warnings are in the label?"}),201),answer=ok(await owner.call("GET",p+"/educational-answers/"+educational.id));
  assert.equal(answer.outcome,"answered");assert.equal(answer.citations[0].text,fixtureLabel().warnings[0]);
  const unsupported=ok(await owner.call("POST",p+"/educational-answers",{cabinetItemId:medicine.id,question:"Should I double my dose?"}),201);assert.equal(ok(await owner.call("GET",p+"/educational-answers/"+unsupported.id)).outcome,"insufficient_evidence");
  ok(await owner.call("PATCH",p+"/educational-answers/"+answer.id+"/feedback",{expectedRevision:0,rating:"helpful"}));
  record("B4",{supportedQuestion:"label warnings",unsupportedQuestion:"personal treatment"},"Exact quoted source and abstention, with feedback",{outcome:answer.outcome,citationMatchesOriginal:true,unsupported:"insufficient_evidence"},{answerId:answer.id});
  const note=ok(await owner.call("POST",p+"/health-notes",{text:"Synthetic end-to-end visit discussion; no clinical advice",recordedAt:clock.toISOString()}),201);
  const exportBody={fromUTC:"2026-11-21T00:00:00.000Z",toUTC:endAt.toISOString(),displayTimezone:"Asia/Dhaka"},report=ok(await owner.call("POST",p+"/report-exports",exportBody),201),meta=ok(await owner.call("GET",p+"/report-exports/"+report.id));
  const analytics=ok(await owner.call("GET",p+"/analytics?"+new URLSearchParams({fromUTC:exportBody.fromUTC,toUTC:exportBody.toUTC,timezone:exportBody.displayTimezone})));
  const expectedCounts={taken:1,skipped:1,pending:9,overdueUnconfirmed:1};for(const [key,value] of Object.entries(expectedCounts)){assert.equal(meta.snapshot[key],value);assert.equal(analytics[key],value);}
  assert.equal(meta.snapshot.refills[0].quantity,"5");assert.equal(meta.snapshot.healthNotes.length,1);
  const pdfResponse=await caregiver.raw(p+"/report-exports/"+report.id+"/content");assert.equal(pdfResponse.status,200);const pdf=Buffer.from(await pdfResponse.arrayBuffer());assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
  const pdfHash=createHash("sha256").update(pdf).digest("hex");
  record("C4",exportBody,"PDF counts match the patient dataset, including unresolved unconfirmed dose",{...Object.fromEntries(Object.keys(expectedCounts).map(key=>[key,meta.snapshot[key]])),refills:meta.snapshot.refills.length,notes:meta.snapshot.healthNotes.length,pdfSha256:pdfHash},{reportId:report.id,noteId:note.id});
  const beforeRestart=sends.length;restartExchangeStart=exchanges.length;await new Promise(r=>server.close(r));server=null;await mongoose.disconnect();await mongoose.connect(process.env.MONGODB_TEST_URI,{dbName});await db.init();await start();
  assert.equal(ok(await owner.call("GET",p+"/cabinet-items/"+medicine.id)).id,medicine.id);
  assert.equal(ok(await caregiver.call("GET",`${p}/followups/${follow.id}`)).status,"resolved");
  const persistedPdf=Buffer.from(await (await caregiver.raw(p+"/report-exports/"+report.id+"/content")).arrayBuffer());assert.deepEqual(persistedPdf,pdf);
  await createTaskWorker({db,telegram,now:()=>new Date(clock)}).deliverOne();assert.equal(sends.length,beforeRestart);
  record("Restart/persistence",{restart:"HTTP server and MongoDB client connection"},"Sessions, sources, outcomes and exact PDF survive; no additional notice",{pdfUnchanged:true,additionalNotices:0,followupStatus:"resolved"},{reportId:report.id});
  const summary={runAt:new Date().toISOString(),synthetic:true,mode:"Real compiled-app HTTP/Express/MongoDB; controlled public/Telegram adapters only",databaseLifecycle:"Disposable database removed after assertions",controlledClock:clock.toISOString(),actors:{patientId:a.patientId,ownerUserId:a.user.id,caregiverUserId:b.user.id,contactUserId:c.user.id},checks,exchangeCount:exchanges.length,controlledNotices:{task:sends.filter(x=>x==="task").length},limitations:["No live Telegram messages or emergency-provider requests","Public Overpass availability remains open","No native-browser or individual student evidence","Restart is HTTP server + database client reconnect; actual worker-process restart evidence is in Steps 28/34/36"]};
  fs.mkdirSync("docs/evidence",{recursive:true});fs.mkdirSync("output/pdf",{recursive:true});fs.writeFileSync("docs/evidence/step37-scenario.json",JSON.stringify(summary,null,2)+"\n");fs.writeFileSync("docs/evidence/step37-exchanges.json",JSON.stringify({runAt:summary.runAt,mode:summary.mode,exchanges},null,2)+"\n");fs.writeFileSync("output/pdf/step37-synthetic-visit.pdf",pdf);
  assert.equal(new Set(checks.map(x=>x.feature)).size,13);
});
