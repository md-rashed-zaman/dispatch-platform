import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, ChevronLeft, CircleCheck, Clock, LoaderCircle, MapPin, Wallet } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { api, ApiError, post, type Attachment, type UploadTicket, type WorkOrder } from "../api";
import { Button, ErrorNote, Panel, Skeleton, StatusPill } from "../components/ui";
import { money, techStatus, timeWindow } from "../format";

/** What the API accepts (UploadRequest): phones turn other camera formats into JPEG for this input. */
const PHOTO_TYPES = ["image/jpeg", "image/png"];
const MAX_BYTES = 10 * 1024 * 1024;
const NOTES_MAX = 2000;

export function TechJobPage() {
  const { id = "" } = useParams();
  const client = useQueryClient();
  const job = useQuery({
    queryKey: ["tech", "job", id],
    queryFn: () => api<WorkOrder>(`/api/me/jobs/${id}`),
    // shortcut: polls while the result is pending, because the live stream serves company staff only.
    refetchInterval: (query) => (query.state.data?.status === "SUBMITTED" ? 10_000 : false),
    refetchOnWindowFocus: true,
  });
  const photos = useQuery({
    queryKey: ["tech", "photos", id],
    queryFn: () => api<Attachment[]>(`/api/work-orders/${id}/attachments`),
    refetchInterval: 4 * 60_000, // the download links last 5 minutes
  });
  // Untouched (null), the box shows the notes sent last time: after a send-back they go again unless edited.
  const [edited, setNotes] = useState<string | null>(null);
  const notes = edited ?? job.data?.completionNotes ?? "";

  const changed = (updated: WorkOrder) => {
    client.setQueryData(["tech", "job", id], updated);
    void client.invalidateQueries({ queryKey: ["tech", "jobs"] });
  };
  const start = useMutation({ mutationFn: () => post<WorkOrder>(`/api/work-orders/${id}/start`), onSuccess: changed });
  const submit = useMutation({
    mutationFn: () => post<WorkOrder>(`/api/work-orders/${id}/submit`, { notes: notes.trim() || undefined }),
    onSuccess: (updated) => {
      setNotes(null);
      changed(updated);
    },
  });

  if (job.isPending) {
    return (
      <div className="space-y-4" aria-label="Loading the job">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 rounded-[10px]" />
        <Skeleton className="h-32 rounded-[10px]" />
      </div>
    );
  }
  if (job.isError) {
    const missing = job.error instanceof ApiError && job.error.problem.status === 404;
    return (
      <>
        <BackLink />
        <div className="mt-4">
          <ErrorNote>{missing ? "This job isn't yours, or it doesn't exist." : job.error.message}</ErrorNote>
        </div>
      </>
    );
  }

  const w = job.data;
  const sentBack = w.status === "IN_PROGRESS" && w.rejectionReason != null;
  const photoCount = photos.data?.length ?? 0;
  const action =
    w.status === "ASSIGNED" ? (
      <Button className="w-full" loading={start.isPending} onClick={() => start.mutate()}>
        Start job
      </Button>
    ) : w.status === "IN_PROGRESS" ? (
      <Button className="w-full" loading={submit.isPending} disabled={photoCount === 0} onClick={() => submit.mutate()} aria-describedby="submit-hint">
        Submit for approval
      </Button>
    ) : null;
  const actionError = start.error ?? submit.error;

  return (
    <div className={action ? "pb-32" : undefined}>
      <BackLink />
      <div className="mt-3 flex items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold leading-tight tracking-tight">{w.title}</h1>
        <div className="mt-1 shrink-0">
          <StatusPill status={w.status} view={techStatus(w.status, sentBack)} />
        </div>
      </div>
      {w.status !== "CANCELLED" && <Steps status={w.status} hasPhotos={photoCount > 0} />}

      <div className="mt-5 space-y-4">
        {sentBack && (
          <Callout tone="bad" title="Sent back by the company">
            <p>{w.rejectionReason}</p>
            <p className="mt-1 text-muted-foreground">Fix it, add photos that show it, and submit again.</p>
          </Callout>
        )}
        {w.status === "SUBMITTED" && (
          <Callout tone="wait" title="Being checked">
            The AI check and then the company review your photos. This page updates by itself.
          </Callout>
        )}
        {(w.status === "APPROVED" || w.status === "PAID") && (
          <Callout tone="good" title={w.status === "PAID" ? "Approved and paid" : "Approved by the company"}>
            {w.status === "PAID" ? "The payout for this job has been made." : "Your payout follows."}
          </Callout>
        )}
        {w.status === "CANCELLED" && <Callout tone="wait" title="Cancelled">The company cancelled this job. There's nothing to do.</Callout>}

        <Panel title="Details">
          <dl className="space-y-3 text-sm">
            <Detail icon={<MapPin className="size-4" />} label="Site">
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${w.site.latitude},${w.site.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="text-link underline-offset-2 hover:underline">
                {w.siteAddress}
              </a>
            </Detail>
            <Detail icon={<Clock className="size-4" />} label="When">
              <span className="data text-[13px]">{timeWindow(w.timeWindow)}</span>
            </Detail>
            <Detail icon={<Wallet className="size-4" />} label="Pay">
              <span className="data text-[13px]">{money(w.budget)}</span>
            </Detail>
          </dl>
          {w.description && <p className="mt-4 whitespace-pre-line border-t border-border pt-4 text-base">{w.description}</p>}
        </Panel>

        <Panel title="Photos should show">
          <ol className="space-y-2.5">
            {w.checklist.map((item, i) => (
              <li key={item.position} className="flex gap-3 text-base">
                <span aria-hidden className="data grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs text-muted-foreground">
                  {i + 1}
                </span>
                {item.description}
              </li>
            ))}
          </ol>
        </Panel>

        {(w.status !== "ASSIGNED" || photoCount > 0) && (
          <Photos workOrderId={id} photos={photos.data} loading={photos.isPending} error={photos.error} canAdd={w.status === "IN_PROGRESS"} />
        )}

        {w.status === "IN_PROGRESS" && <Notes value={notes} onChange={setNotes} />}
        {w.completionNotes && w.status !== "IN_PROGRESS" && (
          <Panel title="Your notes">
            <p className="whitespace-pre-line text-base">{w.completionNotes}</p>
          </Panel>
        )}
      </div>

      {action && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-card/95 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto max-w-[448px]">
            {actionError && (
              <div className="mb-2">
                <ErrorNote>{actionError.message}</ErrorNote>
              </div>
            )}
            {action}
            {w.status === "IN_PROGRESS" && photoCount === 0 && (
              <p id="submit-hint" className="mt-1.5 text-center text-xs text-muted-foreground">Add at least one photo first.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link to="/tech" className="-ml-2 inline-flex h-11 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground">
      <ChevronLeft aria-hidden className="size-4" />
      Jobs
    </Link>
  );
}

const STEPS = ["Start", "Photos", "Submit", "Approved"];

/** Where the job is: step 2 of 4 and so on. Done steps are filled, the current one ringed. */
function Steps({ status, hasPhotos }: { status: WorkOrder["status"]; hasPhotos: boolean }) {
  const current =
    status === "ASSIGNED" ? 0 : status === "IN_PROGRESS" ? (hasPhotos ? 2 : 1) : status === "SUBMITTED" ? 3 : 4;
  return (
    <ol aria-label="Progress" className="mt-5 grid grid-cols-4 gap-1">
      {STEPS.map((step, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li key={step} aria-current={now ? "step" : undefined} className="flex flex-col gap-1.5">
            <span aria-hidden className={`h-1 rounded-full ${done ? "bg-primary" : now ? "bg-primary/40" : "bg-border"}`} />
            <span className={`text-xs ${done || now ? "font-medium text-foreground" : "text-muted-foreground"}`}>
              {step}
              <span className="sr-only">{done ? ", done" : now ? ", current step" : ""}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const TONES = {
  bad: "border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10",
  wait: "border-orange-200 bg-orange-50 dark:border-orange-500/30 dark:bg-orange-500/10",
  good: "border-green-200 bg-green-50 dark:border-green-500/30 dark:bg-green-500/10",
};

function Callout({ tone, title, children }: { tone: keyof typeof TONES; title: string; children: ReactNode }) {
  return (
    <section role={tone === "bad" ? "alert" : "status"} className={`rounded-[10px] border p-4 text-sm ${TONES[tone]}`}>
      <h2 className="flex items-center gap-2 font-semibold">
        {tone === "good" && <CircleCheck aria-hidden className="size-4 text-ok" />}
        {tone === "wait" && <span aria-hidden className="pulse-dot size-2 rounded-full bg-orange-500" />}
        {title}
      </h2>
      <div className="mt-1">{children}</div>
    </section>
  );
}

function Detail({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden className="mt-0.5 text-muted-foreground">{icon}</span>
      <dt className="sr-only">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Notes({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        Notes for the company <span className="font-normal text-muted-foreground">(optional)</span>
      </label>
      <textarea
        id={id}
        value={value}
        maxLength={NOTES_MAX}
        rows={3}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Replaced the cable; the light is green again."
        className="mt-1.5 block w-full rounded-md border border-border bg-card px-3 py-2 text-base placeholder:text-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-primary"
      />
    </div>
  );
}

type Upload = { key: string; name: string; preview: string; error?: string };

/** Confirmed photos, the ones still uploading, and the camera button. */
function Photos(props: { workOrderId: string; photos?: Attachment[]; loading: boolean; error: Error | null; canAdd: boolean }) {
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const previews = useRef(new Set<string>());
  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const forget = (key: string) =>
    setUploads((current) => {
      const gone = current.find((u) => u.key === key);
      if (gone) {
        URL.revokeObjectURL(gone.preview);
        previews.current.delete(gone.preview);
      }
      return current.filter((u) => u.key !== key);
    });

  const add = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = ""; // the same photo can be chosen again after a failure
    for (const file of files) {
      const key = crypto.randomUUID();
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      const problem = !PHOTO_TYPES.includes(file.type)
        ? "Only JPEG or PNG photos."
        : file.size > MAX_BYTES
          ? "Larger than 10 MB."
          : undefined;
      setUploads((current) => [...current, { key, name: file.name, preview, error: problem }]);
      if (problem) continue;
      uploadPhoto(props.workOrderId, file)
        .then(async () => {
          await client.invalidateQueries({ queryKey: ["tech", "photos", props.workOrderId] });
          forget(key);
        })
        .catch((e: unknown) => {
          const error = e instanceof Error ? e.message : String(e);
          setUploads((current) => current.map((u) => (u.key === key ? { ...u, error } : u)));
        });
    }
  };

  const count = props.photos?.length ?? 0;
  return (
    <Panel title={`Photos${count ? ` (${count})` : ""}`}>
      {props.error && <ErrorNote>{props.error.message}</ErrorNote>}
      {props.loading && <Skeleton className="aspect-square w-1/3 rounded-md" />}
      <ul className="grid grid-cols-3 gap-2">
        {props.photos?.map((photo) => (
          <li key={photo.id}>
            <a href={photo.downloadUrl} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-md border border-border bg-muted">
              <img src={photo.downloadUrl} alt={photo.fileName} loading="lazy" className="size-full object-cover" />
            </a>
          </li>
        ))}
        {uploads.map((u) => (
          <li key={u.key} className="relative aspect-square overflow-hidden rounded-md border border-border bg-muted">
            <img src={u.preview} alt="" className={`size-full object-cover ${u.error ? "opacity-30" : "opacity-60"}`} />
            {u.error ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-1.5 text-center">
                <span role="alert" className="text-xs font-medium text-red-800 dark:text-red-300">{u.error}</span>
                <button onClick={() => forget(u.key)} className="min-h-11 cursor-pointer px-2 text-xs text-muted-foreground underline">
                  Dismiss
                </button>
              </div>
            ) : (
              <div className="absolute inset-0 grid place-items-center">
                <LoaderCircle aria-label={`Uploading ${u.name}`} className="size-5 animate-spin text-foreground motion-reduce:animate-none" />
              </div>
            )}
          </li>
        ))}
        {props.canAdd && (
          <li>
            <button
              onClick={() => input.current?.click()}
              className="flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-border text-sm text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground">
              <Camera aria-hidden className="size-5" />
              Add photo
            </button>
            <input ref={input} type="file" accept={PHOTO_TYPES.join(",")} capture="environment" multiple hidden onChange={add} />
          </li>
        )}
      </ul>
      {count === 0 && uploads.length === 0 && !props.loading && !props.canAdd && (
        <p className="text-sm text-muted-foreground">No photos.</p>
      )}
    </Panel>
  );
}

/** Ask for an upload URL, send the bytes straight to storage, then have the server check them. */
async function uploadPhoto(workOrderId: string, file: File): Promise<void> {
  const ticket = await post<UploadTicket>(`/api/work-orders/${workOrderId}/attachments`, {
    fileName: file.name,
    contentType: file.type,
    size: file.size,
  });
  // The browser sets Content-Length itself and drops it from these headers; the rest are signed.
  const sent = await fetch(ticket.url, { method: ticket.method, headers: ticket.headers, body: file }).catch(() => null);
  if (!sent?.ok) {
    throw new Error("The photo didn't upload. Check your connection and try again.");
  }
  await post(`/api/work-orders/${workOrderId}/attachments/${ticket.attachmentId}/confirm`);
}
