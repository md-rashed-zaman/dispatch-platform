import "@fontsource/fira-code/400.css";
import "@fontsource/fira-code/500.css";
import "@fontsource/fira-sans/400.css";
import "@fontsource/fira-sans/500.css";
import "@fontsource/fira-sans/600.css";
import "./index.css";

import { QueryClient, QueryClientProvider, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { StrictMode, useCallback, useState } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Navigate, Outlet, RouterProvider, ScrollRestoration, useLocation } from "react-router";
import { api, type Me, type Page, type StatusChange, type WorkOrderSummary } from "./api";
import { AuthGate } from "./auth";
import { AppShell } from "./components/AppShell";
import { TechShell } from "./components/TechShell";
import { useLiveUpdates } from "./live";
import { WorkOrdersPage } from "./pages/WorkOrdersPage";
import { RecentChanges } from "./recent";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 10_000 } },
});

const isStaff = (roles: string[]) => roles.some((r) => r === "DISPATCHER" || r === "CLIENT_ADMIN");

/** Signed in: company staff get the dispatcher app under /work-orders, technicians theirs under /tech. */
function Layout() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/api/me") });
  const { pathname } = useLocation();
  const onTechPages = pathname === "/tech" || pathname.startsWith("/tech/");

  if (me.isError) {
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <p className="text-lg font-semibold">Couldn't load your account</p>
          <p className="mt-1 text-sm text-muted-foreground">{me.error.message}</p>
          <button className="mt-4 cursor-pointer text-link underline" onClick={() => void me.refetch()}>
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (!me.data) {
    return <div className="min-h-screen" aria-busy="true" />;
  }
  if (me.data.roles.includes("TECHNICIAN")) {
    return onTechPages ? (
      <TechShell>
        <Outlet />
        <ScrollRestoration />
      </TechShell>
    ) : (
      <Navigate to="/tech" replace />
    );
  }
  if (!isStaff(me.data.roles)) {
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <p className="text-lg font-semibold">This app is for companies and their technicians</p>
          <p className="mt-1 text-sm text-muted-foreground">Platform admins use the API.</p>
        </div>
      </div>
    );
  }
  return onTechPages ? <Navigate to="/work-orders" replace /> : <StaffLayout />;
}

/** The dispatcher app: live updates for the whole app, applied to every cached list and page. */
function StaffLayout() {
  const client = useQueryClient();
  const [recent, setRecent] = useState(() => new Map<string, number>());

  const onChange = useCallback(
    (change: StatusChange) => {
      // Update the row in place at once, then refetch quietly so tabs and pages are exact.
      client.setQueriesData<InfiniteData<Page<WorkOrderSummary>>>({ queryKey: ["work-orders", "list"] }, (data) =>
        data && {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((item) => (item.id === change.workOrderId ? { ...item, status: change.to } : item)),
          })),
        });
      void client.invalidateQueries({ queryKey: ["work-orders"] });
      const at = Date.now();
      setRecent((current) => new Map(current).set(change.workOrderId, at));
      setTimeout(
        () => setRecent((current) => {
          if (current.get(change.workOrderId) !== at) return current;
          const next = new Map(current);
          next.delete(change.workOrderId);
          return next;
        }),
        1500,
      );
    },
    [client],
  );
  const live = useLiveUpdates(onChange);

  return (
    <RecentChanges value={recent}>
      <AppShell live={live}>
        <Outlet />
        <ScrollRestoration />
      </AppShell>
    </RecentChanges>
  );
}

/**
 * Created after sign-in, not at module load: the sign-in callback restores the address the user asked for
 * (with its query) first, and the router must start from that, not from /auth/callback.
 */
function App() {
  const [router] = useState(() =>
    createBrowserRouter([
      {
        element: <Layout />,
        children: [
          { path: "/", element: <Navigate to="/work-orders" replace /> },
          { path: "/work-orders", element: <WorkOrdersPage /> },
          // Loaded when first opened: the list is what everyone sees first.
          { path: "/work-orders/new", lazy: () => import("./pages/NewWorkOrderPage").then((m) => ({ Component: m.NewWorkOrderPage })) },
          { path: "/ai-usage", lazy: () => import("./pages/AiUsagePage").then((m) => ({ Component: m.AiUsagePage })) },
          { path: "/work-orders/:id", lazy: () => import("./pages/WorkOrderPage").then((m) => ({ Component: m.WorkOrderPage })) },
          // Technicians (phones): a separate chunk, so dispatchers never download it, and the other way round.
          { path: "/tech", lazy: () => import("./pages/TechHomePage").then((m) => ({ Component: m.TechHomePage })) },
          { path: "/tech/jobs/:id", lazy: () => import("./pages/TechJobPage").then((m) => ({ Component: m.TechJobPage })) },
          { path: "*", element: <Navigate to="/work-orders" replace /> },
        ],
      },
    ]),
  );
  return <RouterProvider router={router} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthGate>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </AuthGate>
  </StrictMode>,
);
