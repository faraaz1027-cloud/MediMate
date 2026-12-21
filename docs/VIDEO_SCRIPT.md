# Presentation video: plan and script

Due: Monday, 11:59 PM. Rules: at most **10 minutes**; every member speaks and shows the
features they built; every member says their **name and ID**.

Plan: about 9 minutes 30 seconds, so a small mistake still fits under 10.

| Part | Who | Features | Time |
|---|---|---|---|
| Opening | Faraaz | The problem, the two people in the demo, the team, how it is built | 0:45 |
| 1 | Faraaz | B1 My cabinet, B2 Label information, B3 Ingredient check, B4 Ask | 2:40 |
| 2 | Sadat | A1 Prescriptions, A2 Schedules, A3 Stock and refill lists, A4 Pharmacies | 2:40 |
| 3 | Sahir | C1 Tasks, C2 Doses, C3 Missed doses, C4 Reports, with the Telegram messages | 3:00 |
| Closing | Sahir | How the features connect, thanks | 0:25 |

Faraaz goes first, because Sadat's prescription uses the medicines that Faraaz adds. Sahir
goes last, because doses, missed doses and reports need some history, which you prepare the
day before.

Words in **bold** are buttons or fields on the screen. Fill in your own IDs where it says
`[ID]`. Use made-up details only: no real patients, phone numbers or e-mails.

---

## 1. The day before (about 1 hour, all three)

**Off camera.** Do not record this part. It only prepares the accounts and data that the
video needs. Do it on the laptop you will record on, the day before recording.

Choose the **recording time** first, for example 9:00 PM tomorrow. Two of the times below
are counted back from it.

### Step 1. Start the app, with Telegram on (2 minutes)

The usual start command turns Telegram off. For the video, start the server with the
command below, which reads the bot settings from `Source/server/.env.telegram.local`.

1. Open PowerShell in the `MediMate-A3` folder. Run `.\Start-MediMate.ps1 -Mode Mongo` and
   leave the window open.
2. Open a second PowerShell window in the `MediMate-A3\Source` folder. Run
   `.\scripts\local.ps1 -Mode Server -Port 1499 -EnableTelegram` and wait for
   "Reminders and missed doses are running".
3. Open a third PowerShell window in `MediMate-A3\Source`. Run
   `.\scripts\local.ps1 -Mode TaskWorker -EnableTelegram` and wait for
   "Task messages started". This one notices when someone presses **Start** in the bot, and
   sends the task messages. Without it, **Connect Telegram** keeps waiting.
4. Open Chrome at `http://127.0.0.1:1499`.

### Step 2. Make the two accounts (5 minutes)

Use made-up e-mails, for example `rahim@example.com` and `nadia@example.com`. Write the
passwords down; you will need them tomorrow.

1. **Patient, in the normal window:** press **Create a new account**. **Email**
   `rahim@example.com`, **Password** at least 12 characters, **Your name** `Rahim Uddin`,
   press **Create account**.
2. **Caregiver, in a private window** (Ctrl + Shift + N in Chrome, Ctrl + Shift + P in Edge),
   at the same address: **Create a new account** with `nadia@example.com` and
   **Your name** `Nadia Uddin`.

### Step 3. Give Nadia access to Rahim (3 minutes)

1. As **Nadia**: **Account → Help someone else → Copy code**.
2. As **Rahim**: **Account → People who can help → Add caregiver**. Paste the code into
   **Code of the caregiver**.
3. Set **Doses and missed doses** to **View and record**, and **Tasks** to
   **View and change**. Missed-dose checks need both of these highest levels. Leave the
   other areas as **View**. Press **Give access**.
4. As Nadia, reload the page. Rahim now appears in the **Patient** list at the bottom left.
   Choose **Rahim Uddin**.

### Step 4. Cetirizine, for Sahir's part (15 minutes)

All of this is done as **Rahim**.

1. **Medicines → My cabinet → Add medicine.** Search `cetirizine`, choose
   **Cetirizine 10 mg, Oral tablet**, tick the box, press **Add to cabinet**.
2. **Prescriptions → Add prescription.** Upload
   `docs/video/1-cetirizine-prescription-day-before.png`. Title `Dr. Hasan, December`.
   Check the card (Cetirizine, 10 mg, 1 tablet, twice daily, 2 weeks). In **In my cabinet**,
   choose Cetirizine. Untick **I still need to check this medicine**. Press **Continue**,
   tick it, press **Confirm**.
3. **Make a schedule** from it:
   - **Dose 1**: 90 minutes before the recording time (9:00 PM → **7:30 PM**)
   - **Dose 2** (**Add time**): 3 minutes after you start recording (→ **9:03 PM**). Its
     reminder arrives during the video, and Sahir records it on camera
   - **Start**: today, now. **End**: in 14 days.
   - Tick the box, press **See the plan**, then **Confirm schedule**.
4. **Refills → Stock → Cetirizine**: **Amount now** `30`, **Unit** tablet,
   **Warn me when this much is left** `5`, **Save count**.
5. **Today → Missed doses → When a dose is missed**: turn it on, **Who checks?** Nadia,
   **Minutes to wait after the dose time** `10` (the shortest), tick the agreement,
   **Save settings**.
6. **Reports → Health notes → Add note**: `Slept well. No dizziness.` → **Save note**.

### Step 5. Excedrin, for Faraaz's part (3 minutes)

As Rahim: **Medicines → My cabinet → Add medicine**. Search `excedrin`, choose an
**Excedrin** tablet, tick the box, **Add to cabinet**. It contains paracetamol too, so
Faraaz can show the ingredient check. A medicine typed by hand (such as "Napa") has no
ingredient list, so it cannot be used for that.

Do **not** add Acetaminophen, a Paracetamol prescription or a pharmacy now. Faraaz and
Sadat add those on camera.

### Step 6. Ask (2 minutes)

As Rahim: **Medicines → Ask → Allow AI answers**, and confirm. If it says AI is not set up
(no Groq key), that is fine: Ask still answers from the labels.

### Step 6b. Connect Telegram (10 minutes)

Sahir shows two Telegram messages on camera: a **dose reminder** to Rahim and a **task
message** to Nadia when Sadat asks her to collect the refill. Each app user needs their own
Telegram account (one Telegram account can only be linked to one user):

- **Rahim's Telegram:** Faraaz's phone
- **Nadia's Telegram:** Sahir's phone

1. As **Nadia**: **Care team → Telegram → Connect Telegram → Open the bot**. In Telegram on
   Sahir's phone, press **Start**. Back in the app, tick
   **This is my account, and I agree to get short messages there**, press **Confirm**. The
   page now says **Connected**.
2. As **Rahim**, the same with Faraaz's phone.
3. As **Rahim**: **Today → Reminders → Turn on reminders**.
4. **Test it:** as Rahim, **Care team → Tasks → New task**, assign it to Nadia, save. Within a
   minute Sahir's phone gets "MediMate: an assigned task has an update…". Then, as Nadia,
   open the test task, press **Accept task** and **Mark as done**, so it is not in the list
   on camera.

If no message arrives, check that the server was started with `-EnableTelegram` (Step 1).
If it still does not work, record without Telegram, and Sahir explains the message instead.

**To show the messages on the laptop screen**, use Telegram Web:

- In the normal Chrome window, open a tab at `web.telegram.org` and log in by scanning the
  QR code with **Faraaz's** phone (Telegram → Settings → Devices → Link Desktop Device).
  This is Rahim's Telegram.
- In the private window, open a tab at `web.telegram.org` and log in with **Sahir's** phone.
  This is Nadia's Telegram.
- In both tabs, open the chat with the MediMate bot, and turn off its notification sound.

### Step 7. This evening: make some history (2 minutes, at the dose times)

At **7:30 PM**, open **Today** as Rahim and press **Taken** on the Cetirizine dose.
Leave the **9:03 PM** dose unrecorded. Ten minutes later it appears under
**Today → Missed doses** for Nadia. Now Sahir's report has a taken and a missed dose.

If nobody is at the laptop at those times, that is fine: both doses become missed, and the
report still has something to show.

### Step 8. Practise (15 minutes)

Each person practises their part once with a stopwatch, without recording. Each part must
fit in its time (Faraaz and Sadat 2:40, Sahir 3:00), and the whole video in 9:30. **Do not press the final buttons that create new
data** (Add to cabinet, Confirm, Save count and similar) during practice, or the live demo
will show duplicates. Practise up to that point.

### On the recording day, before you press Record

- Start the app again with Telegram on (Step 1, all three windows) if the laptop was restarted.
- **Normal Chrome window:** Rahim in one tab, Rahim's Telegram Web in a second tab.
- **Private window:** Nadia in one tab, Nadia's Telegram Web in a second tab. A private
  window forgets its log-ins when it closes, so log in again now.
- Do **not** record the 7:30 PM Cetirizine dose. By 9:00 PM it is a missed dose for Nadia
  (C3), and Nadia's Telegram already has its message.
- The 9:03 PM dose is due during the video. Its reminder arrives in Rahim's Telegram, and
  Sahir records it on camera (C2).
- Before 7:30 PM, clear both chats with the MediMate bot (chat menu → **Clear history**), so
  that only the messages of the video are shown.
- Put both phones on silent, so no sound interrupts the recording.
- Check that the laptop's clock shows Bangladesh time, and that the sound works.

## 2. Recording setup

**Easiest way: all three at one laptop**, with the app open, recorded in one take.

- **Recorder:** OBS Studio (free), or the Snipping Tool's video mode in Windows 11 (press
  **Win + Shift + R**, choose the whole screen, and turn on the microphone).
- **Screen:** browser window full screen, zoom at 110 %, dark or light mode (pick one and keep it).
  Close other tabs and notifications (Windows: turn on **Do not disturb**).
- **Sound:** one headset microphone passed between you, or a quiet room. Do a 10-second test
  recording and listen to it.
- **Two windows, two tabs each:** Rahim and his Telegram Web in the normal window; Nadia
  and her Telegram Web in a private window. Switch windows with **Alt + Tab**, and tabs with
  **Ctrl + Tab**.
- **Camera (optional):** a small face camera in a corner makes it clear who is speaking.

**If you cannot meet:** each records their own part on the same laptop or by screen sharing,
starting with "My name is …". Join the three clips with **Clipchamp** (built into Windows 11):
drag them in order, then **Export → 1080p**. Check that the total is under 10 minutes.

**During recording:** move the mouse slowly, pause one second after each click, and read the
screen aloud only where the script says so. If something fails, say "Let me try that again"
and repeat. Cut it out later in Clipchamp if needed.

---

## 3. Script

### Opening — Faraaz (0:45)

*Screen: the sign-in page, then the Today page as Rahim.*

> Hello, we are Group [number]. I am Faraaz Jamil Chowdhury, ID [ID]. With me are Ihfaz
> Rashid Sadat and Sahir Jawad Chowdhury.
>
> Patients who take several medicines often forget a dose, run out of tablets, or lose
> their prescriptions. Family members want to help, but cannot see what is happening.
> MediMate is a web app that keeps all of this in one place, for the patient and the people
> who care for them.
>
> In this demo, Rahim is the patient, and Nadia is his daughter and caregiver.
>
> The app is built with React in the browser, Node.js and Express on the server, and MongoDB
> for the data. Each of us will now show the four features we built.

### Part 1 — Faraaz: B1 to B4 (2:40)

> I am Faraaz Jamil Chowdhury, ID [ID]. My features are B1 to B4, in the Medicines section.

**B1 My cabinet (0:45)**

1. **Medicines → My cabinet → Add medicine.**
2. Type `paracetamol`, press **Search**.
   > The search uses RxNorm, a free official medicine list from the US. It explains that paracetamol is called
   > acetaminophen in the US, and shows tablets first.
3. Choose "Acetaminophen 500 mg, Oral tablet". Point at the box on the right.
   > Before anything is saved, the patient compares it with their own package.
4. Tick **This matches the name, strength and form on my package**, press **Add to cabinet**.
5. Show the cabinet list.

**B2 Label information (0:40)**

1. Press **Find its label** in the message, or go to **Label information** and choose the medicine.
2. Choose the first label, point at **What it is for**.
   > These are official labels from openFDA, the public data of the US medicine authority. The patient picks the one whose maker matches
   > the box.
3. Tick the box, press **Save label**. Click two sections, such as **Warnings**.
   > The exact words of the label are kept, so they can be read even when openFDA is down.

**B3 Ingredient check (0:35)**

1. **Ingredient check.** Choose the new Acetaminophen and the Excedrin you added the day
   before, press **Compare 2 medicines**. Confirm the ingredients if asked.
   > The check compares the ingredients and warns when two medicines contain the same one,
   > which could mean taking too much.
2. Show the result, press **Mark as reviewed**.

**B4 Ask (0:45)**

1. **Ask.** Press a suggested question, such as **What warnings are on the labels?**
   > Answers from the saved labels are quoted with their source. General answers come from
   > AI and are shown apart.
2. Type `Which of my medicines contain paracetamol?` and press **Ask**.
3. Point at **Ask a professional** at the bottom.
   > Ask never suggests a dose. For an emergency it shows the emergency number at once.

> That was B1 to B4. Now Sadat.

### Part 2 — Sadat: A1 to A4 (2:40)

> I am Ihfaz Rashid Sadat, ID [ID]. My features are A1 to A4: prescriptions, schedules,
> stock and pharmacies.

**A1 Prescriptions (0:45)**

1. **Prescriptions → Add prescription.** Upload
   `docs/video/2-paracetamol-prescription-live-demo.png` (or press **Type it myself**).
   > A photo is read on this computer by Tesseract, a free text reader. Nothing is sent outside.
2. In **Check details**, type the title `Dr. Karim, December`. Open the medicine card.
   > The app has filled in everything it read: Paracetamol, 500 mg, 1 tablet, twice daily,
   > 5 days. The person checks each field against the paper.
   Untick **I still need to check this medicine**.
3. In **In my cabinet**, choose the Acetaminophen 500 mg that Faraaz added.
   > This links the prescription to the real medicine, so the stock and label belong to it.
   > If a medicine is not in the cabinet yet, **Add "…" to my cabinet** adds it in one press.
4. Press **Continue**, tick the medicine, press **Confirm**.
   > Only a confirmed prescription can be used for a schedule. Every change is kept as a version.

**A2 Schedules (0:40)**

1. Press **Make a schedule**. The prescription stays on the right.
2. Set two times, such as 8:00 AM and 8:00 PM, a start and an end. Tick the box,
   press **See the plan**.
   > If the times do not match the prescription, the app warns before saving.
3. Show the days, press **Confirm schedule**.
   > The doses now appear on the Today page.

**A3 Stock and refill lists (0:40)**

1. **Refills → Stock**, open Acetaminophen. Enter **Amount now** `8`, **Unit** tablet,
   **Warn me when this much is left** `10`, press **Save count**.
   > Every dose recorded as taken is subtracted, and the page shows how long the stock lasts.
   > 8 is below the warning of 10, so it is marked as low.
2. **Refill lists → New list from low stock.**
   > The low medicine is put on a list of what to buy.

**A4 Pharmacies (0:40)**

1. **Pharmacies.** Choose the area, or press **Enter coordinates instead** and type
   `23.7465` and `90.3760` (Dhanmondi), press **Search**.
   > The results come from OpenStreetMap, a free world map, nearest first.
2. Open one card, press **Set as preferred**.
3. Back in **Refill lists**, on the new list, press **Ask someone to collect**. Under
   **Who collects it?** choose Nadia, press **Create task**.
   > The task carries the preferred pharmacy, so the caregiver knows where to go.
   > This creates a task for the caregiver, which Sahir shows next.

> That was A1 to A4. Now Sahir.

### Part 3 — Sahir: C1 to C4 (3:00)

> I am Sahir Jawad Chowdhury, ID [ID]. My features are C1 to C4: tasks, doses, missed doses
> and reports.

**C1 Tasks (0:55)**

1. As Rahim: **Care team → Tasks.** Show the refill collection task from Sadat's part.
2. **New task**: title `Buy a pill box`, **Assign to** Nadia, a due date, press **Save task**.
3. Switch to Nadia's window (**Alt + Tab**), and to her **Telegram** tab (**Ctrl + Tab**).
   Show the new messages from the MediMate bot.
   > When Nadia gets a task, she gets this Telegram message: one for the refill Sadat asked
   > her to collect, and one for the task I just made. For privacy, it never names the patient
   > or the medicine. She signs in to see the details.
4. Back to Nadia's MediMate tab: open the task, press **Accept task**, type a handover note,
   press **Add note**. Point at **History** on the right.
   > Every change is recorded, with who did it and when.

**C2 Doses and reminders (0:45)**

1. Switch to Rahim's window, his **Telegram** tab. Show the reminder from the MediMate bot.
   > Rahim turned on reminders, so when his 9:03 dose was due, he got this message.
2. His MediMate tab: **Today**. Point at **Reminders: On** on the right.
   > Today shows each dose of the day: what is due now, what comes later, and what is done.
3. On the Cetirizine dose under **Time to record**, press **Taken**, and open it with the arrow.
   > The details show who recorded it and when, and that it was subtracted from the stock.

**C3 Missed doses (0:35)**

1. **Today → Missed doses.**
   > Rahim did not record his 7:30 dose. Ten minutes later, Nadia was asked to check on him,
   > also by Telegram.
2. Switch to Nadia. Open the missed dose, choose **What happened?**, press **Save result**.
   > The app does not guess that the dose was skipped. A person checks and writes the result.

**C4 Reports (0:45)**

1. As Rahim: **Reports.** Choose **From** a week ago **To** today.
   > The chart shows taken, skipped and missed doses for these dates.
2. Point at **Health notes**, press **Add note**, type `Felt fine today`, press **Save note**.
3. Press **Create PDF** and show the PDF.
   > A clear report for the doctor, in plain words and without ID numbers.

### Closing — Sahir (0:25)

*Screen: the Today page as Rahim.*

> To sum up: a prescription becomes a schedule, and every dose taken lowers the stock.
> Low stock becomes a refill task for a caregiver, reminders and missed doses reach them on
> Telegram, and the report shows everything to the doctor. Thank you for watching.

---

## 4. Before you submit

- [ ] Under 10 minutes
- [ ] All three faces or voices are clear, and each says **name and ID**
- [ ] Each person showed all four of their features
- [ ] Only made-up data on the screen: no real names, phone numbers, e-mails or keys
- [ ] The file plays from start to end; export at 1080p (MP4)

## 5. If something goes wrong

| Problem | What to do |
|---|---|
| The page says it cannot reach the server | Check that both terminals are still running, then reload |
| RxNorm, openFDA or the map is slow | Wait a few seconds and press the button again. Say "It uses a live service" |
| The photo is not read well | Press **Type it myself**. Typing is part of the feature |
| Ask gives no AI answer | Show the label answer. Say "AI answers need the Groq key" |
| No missed dose has appeared | Show the settings and the list, and explain what happens |
| A Telegram message has not arrived | Check that the Telegram worker window (Step 1.3) is running. Wait up to a minute; messages are sent every few seconds. If it still does not come, explain what the message says and go on |
