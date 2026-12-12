# Using Dispatch: a hands-on guide

## What Dispatch is, in one story

Meghna Bank's POS terminal at the Gulshan branch is broken.

1. A **dispatcher** at the bank creates a work order: what's wrong, where, by when, which skills, a checklist.
2. They **publish** it. Dispatch finds verified technicians nearby with those skills and offers them the job.
3. Several technicians **accept** at once; exactly one gets it.
4. The bank **funds** the job (the money is held, not paid yet).
5. The technician **starts**, fixes it, **uploads photos** and **submits**.
6. An **AI check** compares the photos with the checklist. If it's sure everything is done, it approves; if not, a person decides.
7. The dispatcher **approves** (the technician is paid, minus a 10% fee) or **sends it back** with a reason.

Everything the dispatcher sees updates live, within a second, without reloading. The technician's phone page checks every 10 to 15 seconds.

## Who can do what

| User (password `password`) | Role | Company | Uses | Can do |
|---|---|---|---|---|
| `dispatcher.meghna` | Dispatcher | Meghna Bank | Web app | Create, publish, fund, approve, send back and cancel work orders; AI suggestions |
| `admin.meghna` | Company admin | Meghna Bank | Web app | Everything a dispatcher can, plus the **AI usage** page (calls and cost) |
| `dispatcher.shwapno` | Dispatcher | Shwapno | Web app | The same, but sees only Shwapno's work orders (tenant isolation) |
| `tech.rahim` | Technician | none (works for any company) | Web app, phone-sized pages under `/tech` | See offers, accept, start, upload photos, submit, see the result |
| `ops.admin` | Platform admin | Dispatch itself | API only | Feature flags, companies, payouts, the AI experiment report |

Signing in sends company staff to **Work orders** and technicians to their own pages. The platform admin gets "This app is for companies and their technicians" and uses the API.

## The web app's pages

| Page | What's on it |
|---|---|
| **Work orders** | Every work order of your company, its status, a **Live** dot top right. Rows flash when something changes. |
| **New work order** | **Describe the job**: paste a branch's message and **Fill the form** with AI. Then title, description, address, time window, skills (**Suggest from description**), checklist. **Save as draft** or **Publish**. |
| **Work order detail** | The lifecycle, checklist, photos, payment, AI check result. Buttons change with the status: Publish, Fund this job, Approve, Send back, Cancel work order. |
| **AI usage** (company admin) | AI calls and cost per day and feature. |
| **Technician home** `/tech` | **New offers** (pay, address, time, skills, how long the offer lasts, **Accept job**) and **Your jobs** with their status. |
| **Technician job** | Progress (Start, Photos, Submit, Approved), the address (opens maps), what the photos should show, **Add photo** (opens the camera on a phone), notes, and one button at the bottom: **Start job** or **Submit for approval**. Says "Being checked", "Sent back" with the reason, or "Approved". |

## Try it yourself (about 20 minutes)

Before you start: the codespace must be running and port 5173 public ([codespaces.md](codespaces.md)).

### 1. Look around as the dispatcher (3 minutes)

1. Open the link, sign in as `dispatcher.meghna`.
2. Look at the **Work orders** list: 30 sample jobs around Dhaka and Chattogram.
3. Open one. Note the status and which buttons it offers.

### 2. Create and publish a job (3 minutes)

1. **New work order**. Under **Describe the job**, paste a branch's message, for example: "Camera 3 in the vault of our Gulshan branch, Road 11, shows no signal since this morning. Please send someone before 5 pm." Click **Fill the form**: AI fills the empty fields for you to check.
2. Click **Suggest from description** for skills, check the checklist (one item per line).
3. **Publish** (or **Save as draft** and publish later from its page). Dispatch offers it to the nearest technicians with the skills.

Without a Gemini key, both AI buttons say they're unavailable; type the fields yourself.

### 3. Do the job as the technician (5 minutes)

One browser holds one sign-in, so use a second browser or a private window for the technician. Phone-sized is best: open your browser's device toolbar, or use your phone.

1. Keep the **Work orders** list open as `dispatcher.meghna` in the first browser.
2. In the second, open the same link and sign in as `tech.rahim`. The job you published is under **New offers** (Rahim does CCTV and networking within 30 km of Gulshan; a job needing other skills, or far away, goes to other technicians).
3. **Accept job**. The dispatcher's row turns **Assigned** within a second.
4. As the dispatcher, open the job and **Fund this job**, then pay on the stand-in payment page. In the codespace a technician can start only after the bank has paid; before that, **Start job** says "The client hasn't funded this job yet."
5. As Rahim, **Start job**, then **Add photo** for each thing under "Photos should show", add a note, **Submit for approval**. The dispatcher's row turns **Needs your approval**; the job's page shows the AI check.

### 3b. Or let a script play the technician, and the money (5 minutes)

`scripts/demo-phase4.sh` plays the whole story through the API, including payments:

1. Keep the **Work orders** list open in one browser tab.
2. In the codespace's terminal (or `gh codespace ssh -c <name>`), run `DEMO_FAST=1 scripts/demo-phase4.sh`.
3. Watch the list: new jobs appear and change status as the script plays each step: Rahim accepts, the bank pays (twice, but only one payment counts), a fake "paid" notice is ignored, Rahim finishes, the bank approves, a second job is cancelled and refunded. Each change flashes within a second.
4. Open those jobs to see their payment and status.

### 4. Approve or send back (2 minutes)

On a submitted job: **Approve**, or **Send back** with a reason. Watch the technician's page: within 10 seconds it says "Approved", or "Sent back" with your reason, and the technician can add photos and submit again.

### 5. See tenant isolation (1 minute)

Sign out, sign in as `dispatcher.shwapno`. None of Meghna Bank's jobs are there. The database itself refuses to show them, not only the app.

### 6. The company admin (1 minute)

Sign in as `admin.meghna` and open **AI usage**.

## What you can't see in the browser (but can talk about)

These are the parts interviewers ask about; each has a test that proves it:

- **First accept wins:** 50 technicians accepting at the same instant, exactly one gets the job.
- **Events that can't get lost:** every change goes to Kafka through an outbox, even with Kafka down.
- **Payments that can't be faked or charged twice:** Dispatch asks the payment provider itself; retries are safe.
- **A ledger where every taka balances:** double-entry, checked by code and by the database.
- **Feature flags, an MCP server for AI assistants, observability in Grafana, chaos tests.**

The README's first table lists all of them with links to the proof.
