"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Package, Sparkles, User } from "lucide-react";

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
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
      pathname === href
        ? "bg-orange-600 text-white shadow-sm"
        : "text-stone-700 hover:bg-orange-50 hover:text-orange-700"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-600 text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="text-lg text-stone-900">
            Twiggy <span className="text-orange-600">Genie</span>
          </span>
        </Link>

        {user ? (
          <nav className="flex items-center gap-1.5 sm:gap-2">
            <Link href="/" className={navClass("/")}>
              <Sparkles className="h-3.5 w-3.5" />
              <span>Chat</span>
            </Link>
            <Link href="/orders" className={navClass("/orders")}>
              <Package className="h-3.5 w-3.5" />
              <span>Orders</span>
            </Link>
            <Link href="/profile" className={navClass("/profile")}>
              <User className="h-3.5 w-3.5" />
              <span>Profile</span>
            </Link>

            <div className="ml-2 hidden items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-medium text-orange-800 md:flex">
              <span className="uppercase">{user.profile.diet}</span>
              <span className="text-orange-300">•</span>
              <span>{user.profile.city}</span>
            </div>

            <button
              onClick={handleLogout}
              title="Log out"
              className="ml-1 inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </nav>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-full px-4 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-100"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="rounded-full bg-orange-600 px-4 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-orange-700"
            >
              Sign up
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
