"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, MapPin, Package, Sparkles, User } from "lucide-react";
import { BrandMark } from "./ui-primitives";

export interface HeaderUser {
  id: string;
  email: string;
  profile: {
    name: string;
    city: string;
    diet: string;
    allergens: string[];
    defaultBudget: number | null;
    addressText: string;
    lat: number;
    lng: number;
  };
}

const NAV = [
  { href: "/", label: "Order", icon: Sparkles },
  { href: "/orders", label: "Orders", icon: Package },
  { href: "/profile", label: "Profile", icon: User },
];

export function AppHeader({ user }: { user: HeaderUser | null }) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-cream/75 backdrop-blur-xl supports-[backdrop-filter]:bg-cream/65">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-5">
          <Link href="/" className="flex items-center gap-2.5" aria-label="Twiggy home">
            <BrandMark />
            <span className="text-lg font-extrabold tracking-tight text-ink">Twiggy</span>
          </Link>

          {user && (
            <Link
              href="/profile"
              className="hidden items-center gap-2 rounded-full border border-line bg-surface/80 py-1.5 pr-3 pl-2.5 text-sm transition hover:border-brand/40 md:flex"
            >
              <MapPin className="size-4 text-brand" aria-hidden="true" />
              <span className="font-semibold text-ink">{user.profile.city}</span>
              <span className="max-w-48 truncate text-muted">{user.profile.addressText}</span>
            </Link>
          )}
        </div>

        {user ? (
          <nav aria-label="Primary" className="flex items-center gap-1">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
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
            <button
              onClick={handleLogout}
              title="Log out"
              aria-label="Log out"
              className="ml-1 inline-flex size-9 items-center justify-center rounded-full border border-line bg-surface/70 text-muted transition hover:border-coral/40 hover:bg-coral/5 hover:text-coral"
            >
              <LogOut className="size-4" />
            </button>
          </nav>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-full px-4 py-2 text-sm font-semibold text-muted transition hover:bg-surface hover:text-ink"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="rounded-full bg-linear-to-r from-brand to-coral px-5 py-2 text-sm font-bold text-surface shadow-sm shadow-coral/25 transition hover:brightness-105"
            >
              Get started
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
