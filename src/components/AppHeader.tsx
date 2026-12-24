"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, MapPin, Package, Sparkles, User, UtensilsCrossed } from "lucide-react";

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

export function AppHeader({ user }: { user: HeaderUser | null }) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const navClass = (href: string) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition-all ${
      pathname === href
        ? "bg-orange-500 text-white shadow-sm shadow-orange-500/25"
        : "text-stone-600 hover:bg-orange-50 hover:text-orange-600"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/70 bg-white/85 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-md shadow-orange-500/25">
            <UtensilsCrossed className="h-4.5 w-4.5" />
          </span>
          <div className="leading-none">
            <span className="text-lg font-extrabold tracking-tight text-stone-900">
              twiggy
            </span>
            <span className="ml-1 rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-orange-700">
              Genie
            </span>
          </div>
        </Link>

        {user ? (
          <nav className="flex items-center gap-1 sm:gap-2">
            <Link href="/" className={navClass("/")}>
              <Sparkles className="h-3.5 w-3.5" />
              <span>Order</span>
            </Link>
            <Link href="/orders" className={navClass("/orders")}>
              <Package className="h-3.5 w-3.5" />
              <span>Orders</span>
            </Link>
            <Link href="/profile" className={navClass("/profile")}>
              <User className="h-3.5 w-3.5" />
              <span>Profile</span>
            </Link>

            <Link
              href="/profile"
              className="ml-2 hidden items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:border-orange-300 hover:bg-orange-50 md:flex"
            >
              <MapPin className="h-3.5 w-3.5 text-orange-500" />
              <span className="font-semibold">{user.profile.city}</span>
              <span className="text-stone-300">|</span>
              <span className="capitalize">{user.profile.diet}</span>
            </Link>

            <button
              onClick={handleLogout}
              title="Log out"
              className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 text-stone-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </nav>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-full px-4 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-orange-500/25 transition hover:brightness-105"
            >
              Get started
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
