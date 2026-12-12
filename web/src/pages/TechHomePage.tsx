import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Clock, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { api, ApiError, post, type Job, type Offer, type Page } from "../api";
import { Button, ErrorNote, Skeleton, StatusPill } from "../components/ui";
import { money, techStatus, timeWindow } from "../format";

// shortcut: polls, because the live stream serves company staff only (it's per company; a technician has
// none). A per-technician stream, or push to the phone, replaces this when technicians use it for real.
const OFFERS_EVERY_MS = 15_000;
const JOBS_EVERY_MS = 30_000;

export function TechHomePage() {
  const offers = useQuery({
    queryKey: ["tech", "offers"],
    queryFn: () => api<Page<Offer>>("/api/me/offers?limit=50"),
    refetchInterval: OFFERS_EVERY_MS,
    refetchOnWindowFocus: true,
  });
  const jobs = useInfiniteQuery({
    queryKey: ["tech", "jobs"],
    queryFn: ({ pageParam }) =>
      api<Page<Job>>(`/api/me/jobs?${new URLSearchParams(pageParam ? { limit: "20", after: pageParam } : { limit: "20" })}`),
    initialPageParam: "",
    getNextPageParam: (last) => last.next ?? undefined,
    refetchInterval: JOBS_EVERY_MS,
    refetchOnWindowFocus: true,
  });
  const now = useNow(10_000);
  const open = offers.data?.items.filter((o) => new Date(o.expiresAt).getTime() > now) ?? [];
  const myJobs = jobs.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <>
      <section aria-labelledby="offers-title">
        <div className="flex items-center justify-between">
          <h1 id="offers-title" className="text-xl font-semibold tracking-tight">New offers</h1>
          {open.length > 0 && (
            <span className="data rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-link" aria-label={`${open.length} open`}>
              {open.length}
            </span>
          )}
        </div>
        <div className="mt-3 space-y-3">
          {offers.isPending && <Skeleton className="h-44 rounded-[10px]" />}
          {offers.isError && <ErrorNote>{offers.error.message}</ErrorNote>}
          {offers.isSuccess && open.length === 0 && (
            <p className="rounded-[10px] border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              No offers right now. New ones show up here.
            </p>
          )}
          {open.map((offer) => (
            <OfferCard key={offer.id} offer={offer} now={now} />
          ))}
        </div>
      </section>

      <section aria-labelledby="jobs-title" className="mt-8">
        <h2 id="jobs-title" className="text-xl font-semibold tracking-tight">Your jobs</h2>
        <div className="mt-3">
          {jobs.isPending && <Skeleton className="h-20 rounded-[10px]" />}
          {jobs.isError && <ErrorNote>{jobs.error.message}</ErrorNote>}
          {jobs.isSuccess && myJobs.length === 0 && (
            <p className="rounded-[10px] border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              Jobs you accept show up here.
            </p>
          )}
          <ul className="space-y-2">
            {myJobs.map((job) => (
              <li key={job.id}>
                <Link
                  to={`/tech/jobs/${job.id}`}
                  className="flex items-center gap-3 rounded-[10px] border border-border bg-card p-4 transition-colors duration-150 hover:bg-muted active:bg-muted">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <span className="font-medium">{job.title}</span>
                      <StatusPill status={job.status} view={techStatus(job.status, job.rejectionReason != null)} />
                    </div>
                    <div className="mt-1 truncate text-sm text-muted-foreground">{job.siteAddress}</div>
                    <div className="data mt-1 text-[13px]">{timeWindow(job.timeWindow)}</div>
                  </div>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
          {jobs.hasNextPage && (
            <div className="mt-4 text-center">
              <Button variant="secondary" loading={jobs.isFetchingNextPage} onClick={() => jobs.fetchNextPage()}>
                Load more
              </Button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

function OfferCard({ offer, now }: { offer: Offer; now: number }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const accept = useMutation({
    mutationFn: () => post<Offer>(`/api/offers/${offer.id}/accept`),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["tech"] });
      navigate(`/tech/jobs/${offer.workOrderId}`);
    },
  });
  // Taken or expired: nothing left to do here; the next check drops the card.
  const lost = accept.error instanceof ApiError && accept.error.problem.status === 409;

  return (
    <article aria-labelledby={`offer-${offer.id}`} className="rounded-[10px] border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 id={`offer-${offer.id}`} className="font-medium">{offer.title}</h3>
        <span className="data shrink-0 font-medium">{money(offer.budget)}</span>
      </div>
      <p className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
        <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
        {offer.siteAddress}
      </p>
      <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
        <Clock aria-hidden className="size-4 shrink-0" />
        <span className="data text-[13px] text-foreground">{timeWindow(offer.timeWindow)}</span>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {offer.requiredSkills.map((skill) => (
          <span key={skill} className="data rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{skill}</span>
        ))}
        <span className="ml-auto text-xs font-medium text-amber-700 dark:text-amber-400">{expiresIn(offer.expiresAt, now)}</span>
      </div>
      {accept.isError && (
        <div className="mt-3">
          <ErrorNote>{acceptError(accept.error)}</ErrorNote>
        </div>
      )}
      {!lost && (
        <Button className="mt-3 w-full" loading={accept.isPending} disabled={accept.isSuccess} onClick={() => accept.mutate()}>
          Accept job
        </Button>
      )}
    </article>
  );
}

function acceptError(error: Error): string {
  if (error instanceof ApiError && error.problem.type?.endsWith(":already-taken")) {
    return "Another technician accepted this job first.";
  }
  if (error instanceof ApiError && error.problem.type?.endsWith(":offer-closed")) {
    return "This offer has expired.";
  }
  return error.message;
}

function expiresIn(expiresAt: string, now: number): string {
  const minutes = Math.floor((new Date(expiresAt).getTime() - now) / 60_000);
  return minutes < 1 ? "Expires in under a minute" : `Expires in ${minutes} min`;
}

function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
