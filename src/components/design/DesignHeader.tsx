"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, MapPin, Package, Sparkles, User } from "lucide-react";
import { BrandMark } from "./primitives";
import { USER } from "./mock-data";

const NAV = [
  { href: "/design/app", label: "Order", icon: Sparkles },
  { href: "/design/orders", label: "Orders", icon: Package },
  { href: "/design/profile", label: "Profile", icon: User },
];

export function DesignHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-cream/70 backdrop-blur-xl supports-[backdrop-filter]:bg-cream/60">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-5">
          <Link href="/design" className="flex items-center gap-2.5" aria-label="Twiggy home">
            <BrandMark />
            <span className="text-lg font-extrabold tracking-tight text-ink">Twiggy</span>
          </Link>

          <button
            type="button"
            className="hidden items-center gap-2 rounded-full border border-line bg-surface/70 py-1.5 pl-2.5 pr-3 text-sm md:flex"
          >
            <MapPin className="size-4 text-brand" aria-hidden="true" />
            <span className="font-semibold text-ink">{USER.address.label}</span>
            <span className="max-w-44 truncate text-muted">Indiranagar, Bengaluru</span>
            <ChevronDown className="size-4 text-muted" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Primary" className="flex items-center gap-1">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-ink text-cream"
                    : "text-muted hover:bg-surface/80 hover:text-ink"
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">{label}</span>
                <span className="sr-only sm:hidden">{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
