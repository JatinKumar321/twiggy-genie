"use client";

import { useState } from "react";
import { Bell, Briefcase, House, Leaf, LogOut, MapPin, Plus, ShieldCheck, UserRound } from "lucide-react";
import { HIGH_VALUE_THRESHOLD, USER, formatINR } from "./mock-data";

const ALLERGENS = ["Tree nuts", "Peanuts", "Dairy", "Gluten", "Egg", "Soy", "Fish", "Sesame"];

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
      <span className="flex flex-col">
        <span className="text-sm font-bold text-ink">{label}</span>
        <span className="text-xs leading-relaxed text-muted">{description}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? "bg-brand" : "bg-line"}`}
      >
        <span className="sr-only">{label}</span>
        <span
          className={`absolute top-1 size-5 rounded-full bg-surface shadow transition-all ${checked ? "left-6" : "left-1"}`}
        />
      </button>
    </label>
  );
}

function Card({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof Bell;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
        <Icon className="size-5 text-brand" aria-hidden="true" />
        {title}
      </h2>
      {children}
    </section>
  );
}

function Field({ id, label, defaultValue, type = "text" }: { id: string; label: string; defaultValue: string; type?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-bold text-muted">
        {label}
      </label>
      <input
        id={id}
        type={type}
        defaultValue={defaultValue}
        className="h-11 rounded-xl border border-line bg-cream/50 px-3.5 text-sm text-ink focus:border-brand/50 focus:bg-surface focus:outline-none focus:ring-4 focus:ring-brand/10"
      />
    </div>
  );
}

export function ProfileSettings() {
  const [vegOnly, setVegOnly] = useState(false);
  const [allergens, setAllergens] = useState<string[]>(["Tree nuts"]);
  const [threshold, setThreshold] = useState(HIGH_VALUE_THRESHOLD);
  const [notify, setNotify] = useState({ live: true, offers: false, genie: true });

  const toggleAllergen = (a: string) =>
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));

  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="flex flex-col items-center gap-4 self-start rounded-3xl border border-line bg-surface p-6 text-center lg:sticky lg:top-22">
        <span className="flex size-20 items-center justify-center rounded-full bg-linear-to-br from-brand to-coral text-2xl font-extrabold text-surface">
          AM
        </span>
        <div className="flex flex-col">
          <h1 className="text-lg font-extrabold text-ink">{USER.name}</h1>
          <p className="text-sm text-muted">{USER.email}</p>
        </div>
        <dl className="grid w-full grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-cream p-3">
            <dt className="text-[11px] font-bold uppercase tracking-wider text-muted">Orders</dt>
            <dd className="text-lg font-extrabold text-ink">38</dd>
          </div>
          <div className="rounded-2xl bg-cream p-3">
            <dt className="text-[11px] font-bold uppercase tracking-wider text-muted">Since</dt>
            <dd className="text-lg font-extrabold text-ink">2024</dd>
          </div>
        </dl>
        <button
          type="button"
          className="inline-flex items-center gap-2 text-sm font-bold text-coral hover:underline"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Log out
        </button>
      </aside>

      <div className="flex flex-col gap-6">
        <Card title="Account" icon={UserRound}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="name" label="Full name" defaultValue={USER.name} />
            <Field id="phone" label="Phone" type="tel" defaultValue={USER.phone} />
            <div className="sm:col-span-2">
              <Field id="email" label="Email" type="email" defaultValue={USER.email} />
            </div>
          </div>
        </Card>

        <Card title="Saved addresses" icon={MapPin}>
          <ul className="grid gap-3 sm:grid-cols-2">
            <li className="flex flex-col gap-1 rounded-2xl border-2 border-brand bg-brand/5 p-4">
              <span className="flex items-center gap-2 text-sm font-bold text-ink">
                <House className="size-4 text-brand" aria-hidden="true" />
                Home
                <span className="ml-auto rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-surface">Default</span>
              </span>
              <span className="text-xs leading-relaxed text-muted">
                {USER.address.line}, {USER.address.city}
              </span>
            </li>
            <li className="flex flex-col gap-1 rounded-2xl border border-line p-4">
              <span className="flex items-center gap-2 text-sm font-bold text-ink">
                <Briefcase className="size-4 text-muted" aria-hidden="true" />
                Work
              </span>
              <span className="text-xs leading-relaxed text-muted">
                WeWork Galaxy, 43 Residency Road, Bengaluru 560025
              </span>
            </li>
          </ul>
          <button type="button" className="inline-flex w-fit items-center gap-1.5 text-sm font-bold text-brand hover:underline">
            <Plus className="size-4" aria-hidden="true" />
            Add address
          </button>
        </Card>

        <Card title="Food preferences" icon={Leaf}>
          <div className="divide-y divide-line">
            <Toggle
              label="Vegetarian only"
              description="Genie will only suggest and add vegetarian dishes."
              checked={vegOnly}
              onChange={setVegOnly}
            />
          </div>
          <div className="flex flex-col gap-2.5">
            <p className="text-sm font-bold text-ink">Allergies</p>
            <div role="group" aria-label="Allergies" className="flex flex-wrap gap-2">
              {ALLERGENS.map((a) => {
                const on = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleAllergen(a)}
                    className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                      on ? "border-coral bg-coral/10 text-coral" : "border-line bg-surface text-ink hover:border-ink/20"
                    }`}
                  >
                    {a}
                  </button>
                );
              })}
            </div>
            <p className="text-xs leading-relaxed text-muted">
              Dishes containing these are flagged in your bag and skipped by Genie.
            </p>
          </div>
        </Card>

        <Card title="Order safeguards" icon={ShieldCheck}>
          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between">
              <label htmlFor="threshold" className="text-sm font-bold text-ink">
                Ask me twice above
              </label>
              <span className="text-lg font-extrabold tabular-nums text-ink">{formatINR(threshold)}</span>
            </div>
            <input
              id="threshold"
              type="range"
              min={500}
              max={5000}
              step={250}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-full accent-brand"
            />
            <p className="text-xs leading-relaxed text-muted">
              Orders above this amount show a second confirmation before they&apos;re placed. You can only
              lower this from chat — never raise it.
            </p>
          </div>
        </Card>

        <Card title="Notifications" icon={Bell}>
          <div className="divide-y divide-line">
            <Toggle
              label="Live order updates"
              description="Status changes from kitchen to doorstep."
              checked={notify.live}
              onChange={(v) => setNotify((n) => ({ ...n, live: v }))}
            />
            <Toggle
              label="Genie suggestions"
              description="Occasional picks based on what you love."
              checked={notify.genie}
              onChange={(v) => setNotify((n) => ({ ...n, genie: v }))}
            />
            <Toggle
              label="Offers & deals"
              description="Discounts from restaurants near you."
              checked={notify.offers}
              onChange={(v) => setNotify((n) => ({ ...n, offers: v }))}
            />
          </div>
        </Card>

        <div className="flex justify-end gap-3">
          <button type="button" className="rounded-2xl border border-line bg-surface px-5 py-3 text-sm font-bold text-ink">
            Cancel
          </button>
          <button
            type="button"
            className="rounded-2xl bg-linear-to-r from-brand to-coral px-6 py-3 text-sm font-extrabold text-surface shadow-lg shadow-coral/25"
          >
            Save changes
          </button>
        </div>
      </div>
    </main>
  );
}
