import type { Money, Status, TimeWindow } from "./api";

type StatusView = { label: string; className: string; attention?: boolean };

/** Labels and colors per status: design-system/dispatch/MASTER.md, "Status". */
export const STATUS: Record<Status, StatusView> = {
  DRAFT: { label: "Draft", className: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300" },
  PUBLISHED: { label: "Finding technicians", className: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300" },
  ROUTED: { label: "Offered", className: "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300" },
  ASSIGNED: { label: "Assigned", className: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300" },
  IN_PROGRESS: { label: "In progress", className: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  SUBMITTED: {
    label: "Needs your approval",
    className: "bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300",
    attention: true,
  },
  APPROVED: { label: "Approved", className: "bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300" },
  PAID: { label: "Paid", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" },
  CANCELLED: { label: "Cancelled", className: "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-400" },
};

/**
 * The same colors in the technician's words (design-system/dispatch/pages/technician.md): "Needs your approval"
 * is the dispatcher's view of a job the technician is waiting on.
 */
export function techStatus(status: Status, sentBack = false): StatusView {
  if (status === "IN_PROGRESS" && sentBack) {
    return { label: "Sent back", className: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300" };
  }
  const label = { ASSIGNED: "Ready to start", SUBMITTED: "Being checked" }[status as string];
  return label ? { ...STATUS[status], label } : STATUS[status];
}

/** Taka, from minor units (poisha): 300000 -> ৳3,000.00 */
export function money({ minor, currency }: Money): string {
  const amount = (minor / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === "BDT" ? `৳${amount}` : `${currency} ${amount}`;
}

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

/** In the browser's time zone: "1 Dec, 10:00–14:00", or both dates when it spans days. */
export function timeWindow({ startsAt, endsAt }: TimeWindow): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const sameDay = start.toDateString() === end.toDateString();
  return sameDay
    ? `${day.format(start)}, ${time.format(start)}–${time.format(end)}`
    : `${day.format(start)} ${time.format(start)} – ${day.format(end)} ${time.format(end)}`;
}

export function ago(date: Date, now: Date): string {
  const seconds = Math.max(0, Math.round((now.getTime() - date.getTime()) / 1000));
  if (seconds < 60) return `${seconds} s ago`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min ago` : `${Math.round(minutes / 60)} h ago`;
}

export const shortId = (id: string) => id.slice(0, 8);

/**
 * US dollars at a size people can read: AI calls cost fractions of a cent, so amounts under a cent keep two
 * significant digits ($0.0012) instead of rounding to $0.00, which would read as free.
 */
export function usd(amount: number): string {
  if (amount === 0) return "$0.00";
  if (amount >= 0.01) {
    return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `$${amount.toFixed(1 - Math.floor(Math.log10(amount)))}`;
}

export const count = (n: number) => n.toLocaleString("en-US");
