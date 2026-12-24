import Link from "next/link";
import { ArrowRight, Lock, ShieldCheck, Sparkles, Terminal } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { ChatWorkspace } from "@/components/ChatWorkspace";
import { getCurrentSessionUser } from "@/lib/services/session-http";

export const dynamic = "force-dynamic";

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
      <div className="min-h-screen bg-[#fffbf7]">
        <AppHeader user={headerUser} />
        <ChatWorkspace user={headerUser} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fffbf7]">
      <AppHeader user={null} />
      <main className="mx-auto max-w-5xl px-6 py-20 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1 text-xs font-semibold text-orange-700">
          <Sparkles className="h-3.5 w-3.5" />
          6 Indian Cities • 120 Restaurants • 3,000 Dishes
        </span>
        <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-stone-900 sm:text-5xl">
          AI food ordering that{" "}
          <span className="text-orange-600">never breaks your rules</span>.
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-stone-600 sm:text-lg">
          Order with Twiggy Genie or connect any MCP client (Cursor, Claude Desktop, MCP
          Inspector) at <code className="rounded bg-stone-100 px-1.5 py-0.5 text-sm">/mcp</code>.
          Allergens, diets, hours, budgets, and confirmations are enforced in server code.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 rounded-full bg-orange-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700"
          >
            Start ordering <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-6 py-3 text-sm font-semibold text-stone-800 transition hover:bg-stone-50"
          >
            Log in (demo available)
          </Link>
        </div>

        <div className="mt-16 grid grid-cols-1 gap-4 text-left sm:grid-cols-3">
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <ShieldCheck className="h-6 w-6 text-orange-600" />
            <h3 className="mt-3 font-semibold text-stone-900">Guardrails in code</h3>
            <p className="mt-1 text-sm text-stone-600">
              Single policy module enforces veg, Jain, eggetarian, allergen synonyms, fish
              allergy blocking, and unverifiable allergen refusal.
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <Lock className="h-6 w-6 text-orange-600" />
            <h3 className="mt-3 font-semibold text-stone-900">Transactional confirmation</h3>
            <p className="mt-1 text-sm text-stone-600">
              The LLM never gets <code className="text-xs">place_order</code>. Orders require a
              single-use 5-minute confirmation ID (plus a second confirm above ₹2,000).
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <Terminal className="h-6 w-6 text-orange-600" />
            <h3 className="mt-3 font-semibold text-stone-900">Standard MCP server</h3>
            <p className="mt-1 text-sm text-stone-600">
              Stateless Streamable HTTP at <code className="text-xs">/mcp</code> with hashed
              bearer tokens and zero prompt-injection exposure.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
