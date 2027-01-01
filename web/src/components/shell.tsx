import type { ReactNode } from "react";
import { FlaskIcon, PlugsConnectedIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { Link, Outlet } from "@tanstack/react-router";
import { Mark } from "./ui.tsx";

const links = [
  { to: "/test", label: "Test", Icon: FlaskIcon },
  { to: "/your-results", label: "Your results", Icon: UploadSimpleIcon },
  { to: "/agents", label: "Agents", Icon: PlugsConnectedIcon },
] as const;

export function Shell(): ReactNode {
  return (
    <div className="min-h-dvh bg-background md:grid md:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="border-b border-sidebar-border bg-sidebar px-4 py-3 md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:border-r md:border-b-0 md:p-4">
        <Link to="/" className="flex w-fit items-center gap-2 rounded-md font-heading text-[15px] font-bold md:mb-6 md:px-2">
          <Mark /> Match check
        </Link>
        <nav aria-label="Main" className="mt-2 flex gap-1 md:mt-0 md:flex-col">
          {links.map(({ to, label, Icon }) => (
            <Link key={to} to={to} className="flex items-center gap-2 rounded-lg px-2.5 py-2 font-medium whitespace-nowrap text-muted-foreground hover:bg-accent hover:text-foreground" activeProps={{ className: "bg-accent !text-foreground" }}>
              <Icon size={16} aria-hidden className="shrink-0" /> {label}
            </Link>
          ))}
        </nav>
        <p className="caption mt-2 md:mt-auto md:px-2">Unofficial prototype. Not affiliated with Pancake.</p>
      </aside>
      <main className="mx-auto w-full max-w-[1080px] min-w-0 px-4 py-6 md:px-8 md:py-10">
        <Outlet />
      </main>
    </div>
  );
}
