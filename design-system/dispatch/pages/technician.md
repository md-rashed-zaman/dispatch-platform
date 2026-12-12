# Technician screens (overrides: status labels, layout width; layout specs)

Two screens for a technician (role TECHNICIAN) on a phone, inside the same web app. Designed at 375 px first; on a wider screen the column stays 480 px wide and centred.

## How it was made

With the ui-ux-pro-max plugin (2.15.0) on top of the master:

| Taken from the plugin | Not taken, and why |
|---|---|
| Product type **Logistics/Delivery**: Minimalism & Swiss + flat, blue brand, orange for "in motion", green for "delivered" (matches the master) | Its "Dark Mode (OLED)" secondary style: the master's light/dark from the OS stays |
| UX: a step indicator for a multi-step process ("Step 2 of 4"), 44 px touch targets, fixed bars must not cover content (page padding as tall as the bar) | A bottom tab bar: there are only two things to look at (offers, jobs), so one scrolling page is simpler |
| Pre-delivery checklist: 375 px, reduced motion, dark mode contrast, safe areas, icons from one family (Lucide) | |

## Status labels (override)

The master's labels speak to the dispatcher ("Needs your approval"). A technician sees the same colors with their own words:

| Status | Label | Note |
|---|---|---|
| ASSIGNED | Ready to start | |
| IN_PROGRESS | In progress | "Sent back" (red tint) when the company rejected it, with the reason on the job page |
| SUBMITTED | Being checked | dot pulses: the AI check, then the company |
| APPROVED | Approved | |
| PAID | Paid | |
| CANCELLED | Cancelled | |

## 1. Home `/tech`

```
[■ Dispatch]  Technician                  [⎋]
---------------------------------------------
New offers                                 2
┌───────────────────────────────────────────┐
│ ATM not dispensing             ৳3,500.00  │
│ ⌖ Gulshan Avenue, Dhaka                   │
│ ◷ 14 Dec, 10:00–14:00                     │
│ [atm] [electrical]       Expires in 4 min │
│ [            Accept job            ]      │
└───────────────────────────────────────────┘
Your jobs
┌───────────────────────────────────────────┐
│ CCTV camera offline     ● In progress   › │
│ Banani, Dhaka · 13 Dec, 09:00–12:00       │
└───────────────────────────────────────────┘
```

- Offers: `GET /api/me/offers`, checked every 15 s and when the tab comes back into view. Accept is one tap, no confirm: the first technician to accept wins, so speed matters. Then the job page opens.
- 409 already-taken: the card says "Another technician accepted this job first." and leaves the list on the next check. 409 offer-closed: "This offer has expired."
- Jobs: `GET /api/me/jobs`, newest first, "Load more" for older ones. A sent-back job shows "Sent back".
- Empty offers: "No offers right now. New ones show up here." Empty jobs: "Jobs you accept show up here."

## 2. Job `/tech/jobs/:id`

```
‹ Jobs
CCTV camera offline                ● In progress
 ●━━━━━━●━━━━━━○━━━━━━○
 Start  Photos  Submit  Approved
┌ Sent back ─────────────────────────────────┐
│ The photo doesn't show the camera's light. │
└────────────────────────────────────────────┘
DETAILS     address (opens maps), window, pay, description
PHOTOS SHOULD SHOW   1. … 2. …   (the checklist)
PHOTOS (2)  [img] [img] [+ Add photo]
NOTES       [textarea]
---------------------------------------------
[         Submit for approval          ]   (fixed bottom bar)
```

- Read: `GET /api/me/jobs/{id}`; checked every 10 s while it's being checked (SUBMITTED), so the result shows up by itself.
- Fixed bottom bar with the next action, padded for the phone's safe area: ASSIGNED "Start job"; IN_PROGRESS "Submit for approval" (needs at least one photo, says so under the button). None once submitted.
- Photos: the file input opens the camera on phones (`capture="environment"`), JPEG or PNG up to 10 MB. Each file: ask for an upload URL, PUT the bytes, confirm. A tile shows a spinner while it uploads and the error in words if it fails.
- After submitting: a panel "Being checked. The AI check and then the company review your photos." Approved: "Approved by the company." Paid: "Paid."
