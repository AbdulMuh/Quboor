import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { NotificationBell } from "@/components/notification-bell";

const NAV = [
  { href: "/", label: "Remember" },
  { href: "/my-memorials", label: "My memorials" },
  { href: "/create", label: "Create" },
];

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  return (
    <div className="flex min-h-[100dvh] flex-col">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-5 sm:gap-4">
          <Link href="/" className="group flex shrink-0 items-baseline gap-2" data-testid="link-home-logo">
            <span className="font-display text-2xl font-semibold tracking-tight text-primary">Quboor</span>
            <span className="font-arabic text-lg text-accent transition-opacity group-hover:opacity-100 opacity-70">قبور</span>
          </Link>
          <nav className="ml-auto flex min-w-0 items-center gap-0.5 overflow-x-auto text-sm">
            {NAV.map((n) => {
              const active = n.href === "/" ? loc === "/" : loc.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  data-testid={`link-nav-${n.label.toLowerCase().replace(/\s/g, "-")}`}
                  className={cn(
                    "relative whitespace-nowrap rounded-full px-3 py-1.5 transition-colors",
                    active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {n.label}
                  {active && <span className="absolute inset-x-3 -bottom-0.5 h-px bg-accent" />}
                </Link>
              );
            })}
          </nav>
          <NotificationBell />
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-5 py-8 text-sm text-muted-foreground sm:flex-row">
          <p className="font-display text-base italic">Inna lillahi wa inna ilayhi raji'un.</p>
          <p>To Allah we belong, and to Him we return.</p>
        </div>
      </footer>
    </div>
  );
}
