import Link from "next/link";
import { ArrowRight, Clock, ShieldCheck, Sparkles, Utensils } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { ChatWorkspace } from "@/components/ChatWorkspace";
import { getCurrentSessionUser } from "@/lib/services/session-http";

export const dynamic = "force-dynamic";

const CITY_CARDS = [
  { name: "Bengaluru", emoji: "🥞", count: "20 spots" },
  { name: "Mumbai", emoji: "🌊", count: "20 spots" },
  { name: "Delhi", emoji: "🍛", count: "20 spots" },
  { name: "Hyderabad", emoji: "🍚", count: "20 spots" },
  { name: "Pune", emoji: "🥟", count: "20 spots" },
  { name: "Chennai", emoji: "☕", count: "20 spots" },
];

export default async function HomePage() {
  const user = await getCurrentSessionUser();

  if (user) {
    const headerUser = {
      id: user.userId,
      email: user.email,
      profile: {
        name: user.profile.name,
        city: user.profile.city,
        diet: user.profile.diet,
        allergens: user.profile.allergens,
        defaultBudget: user.profile.defaultBudget,
        addressText: user.profile.addressText,
        lat: user.profile.lat,
        lng: user.profile.lng,
      },
    };
    return (
      <div className="min-h-screen bg-[#faf7f4]">
        <AppHeader user={headerUser} />
        <ChatWorkspace user={headerUser} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf7f4]">
      <AppHeader user={null} />

      <main className="mx-auto max-w-6xl px-6 pt-16 pb-20">
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-orange-500 via-orange-600 to-rose-600 p-10 text-white shadow-2xl shadow-orange-500/20 sm:p-16">
          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1 text-xs font-semibold backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" />
              120 restaurants • 3,000 dishes • 6 cities
            </span>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight sm:text-6xl">
              Crave it. Say it.
              <br />
              Eat safely.
            </h1>
            <p className="mt-4 max-w-xl text-base text-orange-50 sm:text-lg">
              Browse top-rated spots or just tell Genie what you&apos;re in the mood for.
              Your diet, allergies, and budget are always respected — automatically.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-bold text-orange-600 shadow-lg transition hover:scale-[1.02]"
              >
                Order now <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
              >
                Sign in (demo ready)
              </Link>
            </div>
          </div>

          <div className="pointer-events-none absolute -right-10 -bottom-10 hidden text-[14rem] leading-none opacity-20 md:block">
            🍜
          </div>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {CITY_CARDS.map((c) => (
            <div
              key={c.name}
              className="rounded-2xl border border-stone-200/80 bg-white p-4 text-center shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md"
            >
              <div className="text-3xl">{c.emoji}</div>
              <div className="mt-2 text-sm font-bold text-stone-900">{c.name}</div>
              <div className="text-[11px] text-stone-400">{c.count}</div>
            </div>
          ))}
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
              <Utensils className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-stone-900">
              Browse or chat seamlessly
            </h3>
            <p className="mt-1.5 text-sm text-stone-500">
              Explore full menus by cuisine, or ask Genie in plain English (or Hinglish)
              for spicy, mild, Jain, or quick picks.
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-stone-900">
              Allergies handled for you
            </h3>
            <p className="mt-1.5 text-sm text-stone-500">
              Dishes matching your allergens or dietary rules are filtered out before you
              even see them, and you always confirm before paying.
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-sky-600">
              <Clock className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-stone-900">
              Live order tracking
            </h3>
            <p className="mt-1.5 text-sm text-stone-500">
              Watch every step from kitchen prep to doorstep in real time — and cancel
              easily right after ordering if plans change.
            </p>
          </div>
        </div>

        <footer className="mt-14 border-t border-stone-200/70 pt-6 text-center text-xs text-stone-400">
          Twiggy Genie • For developers &amp; external AI apps, remote MCP endpoint available at{" "}
          <code className="rounded bg-stone-100 px-1.5 py-0.5 text-stone-600">/mcp</code>.
        </footer>
      </main>
    </div>
  );
}
