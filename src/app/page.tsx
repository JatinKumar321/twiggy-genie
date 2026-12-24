import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ArrowRight, Check, Clock, ShieldCheck, Sparkles, Store } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { ChatWorkspace } from "@/components/ChatWorkspace";
import { LoopVideo } from "@/components/LoopVideo";
import {
  getCuisineImage,
  RatingBadge,
  VegMark,
} from "@/components/ui-primitives";
import { getDb } from "@/db";
import { restaurants } from "@/db/schema";
import { getCurrentSessionUser } from "@/lib/services/session-http";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    title: "Say what you crave",
    body: "“Something spicy under ₹300, no peanuts.” Plain English or Hinglish works.",
    image: "/media/step-crave.jpg",
    alt: "Ordering dinner comfortably from a sofa",
  },
  {
    title: "Genie checks it",
    body: "Diet, allergens, hours, prices and delivery time — checked before it hits your bag.",
    image: "/media/step-check.jpg",
    alt: "Chef carefully plating fresh curry",
  },
  {
    title: "You confirm",
    body: "Nothing is placed until you confirm. Orders above ₹2,000 ask a second time.",
    image: "/media/step-confirm.jpg",
    alt: "Fresh food bag handed over at the doorstep",
  },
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
      <div className="min-h-screen bg-cream">
        <AppHeader user={headerUser} />
        <ChatWorkspace user={headerUser} />
      </div>
    );
  }

  // Real top-rated open restaurants — deduplicated by cuisine for visual variety (zero mock data)
  let popular: Array<{
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
    openHours: string;
  }> = [];
  try {
    const allOpen = await getDb()
      .select({
        id: restaurants.id,
        name: restaurants.name,
        city: restaurants.city,
        cuisine: restaurants.cuisine,
        rating: restaurants.rating,
        openHours: restaurants.openHours,
      })
      .from(restaurants)
      .where(eq(restaurants.isOpen, true))
      .orderBy(desc(restaurants.rating));

    const seenCuisine = new Set<string>();
    for (const r of allOpen) {
      if (seenCuisine.has(r.cuisine)) continue;
      seenCuisine.add(r.cuisine);
      popular.push(r);
      if (popular.length === 4) break;
    }
  } catch {
    popular = [];
  }

  // Pick a savory/spicy cuisine for the hero preview card to match the floating craving bubble
  const featured =
    popular.find((r) =>
      ["North Indian", "South Indian", "Biryani", "Chinese"].includes(r.cuisine)
    ) ?? popular[0];

  return (
    <div className="min-h-screen bg-cream">
      <AppHeader user={null} />

      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-10 pb-16 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:pt-16">
          <div className="flex flex-col gap-7">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-brand/20 bg-brand/10 px-3 py-1 text-xs font-bold text-brand">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Meet Genie, your food concierge
            </span>
            <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight text-ink text-balance sm:text-6xl">
              Tell us the craving.{" "}
              <span className="bg-linear-to-r from-brand to-coral bg-clip-text text-transparent">
                We&apos;ll handle dinner.
              </span>
            </h1>
            <p className="max-w-lg text-base leading-relaxed text-muted text-pretty sm:text-lg">
              Chat with Genie or browse 120 kitchens across six Indian cities. Every bag
              is checked for your diet, allergens and budget before you confirm.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/signup"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-brand to-coral px-6 py-4 text-base font-extrabold text-surface shadow-lg shadow-coral/25 transition hover:brightness-105"
              >
                Start with Genie
                <ArrowRight className="size-5" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-6 py-4 text-base font-bold text-ink transition hover:border-ink/20"
              >
                <Store className="size-5 text-brand" aria-hidden="true" />
                Sign in (demo ready)
              </Link>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-muted">
              <li className="flex items-center gap-2">
                <Clock className="size-4 text-brand" aria-hidden="true" />
                Live order tracking
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-brand" aria-hidden="true" />
                Allergen-checked bags
              </li>
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="aspect-[4/5] overflow-hidden rounded-[2.5rem] bg-ink/10 shadow-2xl shadow-ink/10 sm:aspect-[5/5]">
              <LoopVideo
                src="/media/hero-loop.mp4"
                poster="/media/hero-poster.jpg"
                label="Close-ups of biryani, crispy dosa, and freshly grilled tikka"
                className="size-full object-cover"
                showControl
              />
            </div>

            <div className="absolute top-8 -left-2 flex max-w-[78%] flex-col gap-2 sm:-left-8">
              <p className="animate-message-in self-end rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm text-cream shadow-xl">
                Something spicy under ₹300, no peanuts
              </p>
            </div>

            <div className="absolute -right-2 bottom-6 w-[84%] rounded-3xl border border-line bg-surface/95 p-4 shadow-2xl shadow-ink/15 backdrop-blur sm:-right-6 sm:w-80">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-full bg-linear-to-br from-brand to-coral text-surface">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold text-ink">Genie</span>
                <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-veg/10 px-2 py-0.5 text-[11px] font-bold text-veg">
                  <Check className="size-3" aria-hidden="true" />3 steps checked
                </span>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <img
                  src={getCuisineImage(featured?.cuisine ?? "North Indian")}
                  alt=""
                  className="size-14 rounded-xl object-cover"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
                    <VegMark vegType="veg" />
                    <span className="truncate">
                      {featured?.name ?? "Chef's Spicy Pick"}
                    </span>
                  </span>
                  <span className="text-xs text-muted">
                    {featured ? `${featured.city} · ${featured.cuisine}` : "Fast delivery"}
                  </span>
                </div>
                {featured && <RatingBadge rating={featured.rating} />}
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="how-heading"
          className="border-y border-line bg-surface/60"
        >
          <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-14 sm:px-6">
            <h2
              id="how-heading"
              className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl"
            >
              Three taps from hungry to happy
            </h2>
            <ol className="grid gap-6 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex flex-col gap-3">
                  <div className="relative aspect-[16/10] overflow-hidden rounded-3xl bg-line/40">
                    <img
                      src={s.image}
                      alt={s.alt}
                      className="size-full object-cover"
                    />
                    <span className="absolute top-3 left-3 flex size-9 items-center justify-center rounded-full bg-ink text-sm font-extrabold text-cream shadow-md">
                      {i + 1}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-ink">{s.title}</h3>
                  <p className="text-sm leading-relaxed text-muted">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {popular.length > 0 && (
          <section
            aria-labelledby="popular-heading"
            className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-14 sm:px-6"
          >
            <div className="flex items-end justify-between gap-4">
              <h2
                id="popular-heading"
                className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl"
              >
                Top-rated kitchens open now
              </h2>
              <Link
                href="/signup"
                className="text-sm font-bold text-brand hover:underline"
              >
                See all
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {popular.map((r) => (
                <Link
                  key={r.id}
                  href="/signup"
                  className="group flex flex-col gap-3"
                >
                  <div className="aspect-[4/3] overflow-hidden rounded-3xl bg-line/40">
                    <img
                      src={getCuisineImage(r.cuisine)}
                      alt={`${r.cuisine} food from ${r.name}`}
                      className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col">
                      <h3 className="truncate font-extrabold text-ink">{r.name}</h3>
                      <p className="text-sm text-muted">
                        {r.cuisine} · {r.city}
                      </p>
                    </div>
                    <RatingBadge rating={r.rating} />
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-7xl flex-col justify-between gap-2 px-4 py-8 text-sm text-muted sm:flex-row sm:px-6">
            <p>
              Twiggy Genie · External AI apps (MCP):{" "}
              <code className="rounded bg-surface px-1.5 py-0.5 text-xs text-ink">
                /mcp
              </code>
            </p>
            <p>Bengaluru · Mumbai · Delhi · Hyderabad · Chennai · Pune</p>
          </div>
        </footer>
      </main>
    </div>
  );
}
