import { LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth";

/** The technician's app bar and a phone-width column (design-system/dispatch/pages/technician.md). */
export function TechShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-border bg-card/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[480px] items-center gap-3 px-4">
          <Link to="/tech" className="flex items-center gap-2 font-semibold tracking-tight">
            <span aria-hidden className="size-2.5 rounded-[3px] bg-primary" />
            Dispatch
          </Link>
          <span aria-hidden className="h-5 w-px bg-border" />
          <span className="truncate text-sm text-muted-foreground">{user.profile.name ?? user.profile.preferred_username}</span>
          <button
            onClick={signOut}
            aria-label="Sign out"
            title="Sign out"
            className="ml-auto grid size-11 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground">
            <LogOut className="size-4" />
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-[480px] px-4 py-5">{children}</main>
    </div>
  );
}
