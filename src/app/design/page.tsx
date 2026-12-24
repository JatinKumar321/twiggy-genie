import Link from "next/link";
import { ArrowRight, Check, Clock, ShieldCheck, Sparkles, Store } from "lucide-react";
import { DISHES, RESTAURANTS, formatINR } from "@/components/design/mock-data";
import { RatingBadge, VegMark } from "@/components/design/primitives";
import { LoopVideo } from "@/components/design/LoopVideo";

const STEPS = [
  {
    title: "Say what you crave",
    body: "“Something spicy for two, no nuts.” Plain words are enough.",
    image: "/design/media/step-crave.jpg",
    alt: "A woman relaxing on a sofa, typing a food request on her phone",
  },
  {
    title: "Genie checks it",
    body: "Diet, allergens, prices and delivery time — verified before it hits your bag.",
    image: "/design/media/step-check.jpg",
    alt: "A chef garnishing a copper bowl of curry in a restaurant kitchen",
  },
  {
    title: "You confirm",
    body: "Nothing is ordered until you tap Place Order. Big orders need a second yes.",
    image: "/design/media/step-confirm.jpg",
    alt: "A delivery partner handing a paper food bag to a smiling customer at her door",
  },
];

function HeroVisual() {
  const dish = DISHES[0]!;
  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div className="aspect-[4/5] overflow-hidden rounded-[2.5rem] sm:aspect-[5/5]">
        <LoopVideo
          src="/design/media/hero-loop.mp4"
          poster="/design/media/hero-poster.jpg"
          label="Slow close-ups of biryani, masala dosa and paneer tikka"
          className="size-full object-cover"
        />
      </div>

      <div className="absolute -left-2 top-8 flex max-w-[78%] flex-col gap-2 sm:-left-8">
        <p className="animate-message-in self-end rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm text-cream shadow-xl">
          Spicy biryani for two, no nuts
        </p>
      </div>

      <div className="absolute -right-2 bottom-6 w-[82%] rounded-3xl border border-line bg-surface/95 p-4 shadow-2xl shadow-ink/15 backdrop-blur sm:-right-6 sm:w-80">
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
          <img src={dish.image} alt="" className="size-14 rounded-xl object-cover" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <VegMark veg={dish.veg} />
              <span className="truncate">{dish.name}</span>
            </span>
            <span className="text-xs text-muted">Meghana Foods · 28 min</span>
          </div>
          <span className="text-sm font-extrabold text-ink">{formatINR(dish.price)}</span>
        </div>
      </div>
    </div>
  );
}

export default function DesignLandingPage() {
  const popular = RESTAURANTS.slice(0, 4);

  return (
    <main>
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:pt-16">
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
            Chat with Genie or browse 120 top-rated kitchens across six cities. Every bag is checked
            for your diet, allergens and budget before you pay.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              href="/design/app"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-brand to-coral px-6 py-4 text-base font-extrabold text-surface shadow-lg shadow-coral/25"
            >
              Start with Genie
              <ArrowRight className="size-5" aria-hidden="true" />
            </Link>
            <Link
              href="/design/app"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-6 py-4 text-base font-bold text-ink hover:border-ink/20"
            >
              <Store className="size-5 text-brand" aria-hidden="true" />
              Browse restaurants
            </Link>
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-muted">
            <li className="flex items-center gap-2">
              <Clock className="size-4 text-brand" aria-hidden="true" />
              Avg. 26 min delivery
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-brand" aria-hidden="true" />
              Allergen-checked bags
            </li>
          </ul>
        </div>
        <HeroVisual />
      </section>

      <section aria-labelledby="how-heading" className="border-y border-line bg-surface/60">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-14 sm:px-6">
          <h2 id="how-heading" className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Three taps from hungry to happy
          </h2>
          <ol className="grid gap-6 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex flex-col gap-3">
                <div className="relative aspect-[4/3] overflow-hidden rounded-3xl">
                  <img src={s.image} alt={s.alt} className="size-full object-cover" loading="lazy" />
                  <span className="absolute left-3 top-3 flex size-9 items-center justify-center rounded-full bg-ink text-sm font-extrabold text-cream shadow-lg">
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

      <section aria-labelledby="popular-heading" className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-14 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <h2 id="popular-heading" className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Loved in Indiranagar tonight
          </h2>
          <Link href="/design/app" className="text-sm font-bold text-brand hover:underline">
            See all
          </Link>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {popular.map((r) => (
            <Link key={r.id} href="/design/app" className="group flex flex-col gap-3">
              <div className="aspect-[4/3] overflow-hidden rounded-3xl">
                <img
                  src={r.image}
                  alt={`Food from ${r.name}`}
                  className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col">
                  <h3 className="font-extrabold text-ink">{r.name}</h3>
                  <p className="text-sm text-muted">
                    {r.cuisineLabel.split(",")[0]} · {r.etaMins} min
                  </p>
                </div>
                <RatingBadge rating={r.rating} />
              </div>
            </Link>
          ))}
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-2 px-4 py-8 text-sm text-muted sm:flex-row sm:px-6">
          <p>Twiggy — design preview with mock data.</p>
          <p>Bengaluru · Mumbai · Delhi · Hyderabad · Chennai · Pune</p>
        </div>
      </footer>
    </main>
  );
}
