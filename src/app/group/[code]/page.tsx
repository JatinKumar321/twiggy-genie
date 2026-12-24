"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Check, Copy, Plus, ShoppingBag, Users } from "lucide-react";
import { AppHeader, type HeaderUser } from "@/components/AppHeader";
import { RatingBadge, VegMark } from "@/components/ui-primitives";

interface GroupItem {
  participant_name: string;
  dish_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  unit_price: number;
  quantity: number;
  line_total: number;
}

interface GroupOrderData {
  id: string;
  code: string;
  title: string;
  status: "OPEN" | "IMPORTED" | "CANCELLED";
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
    open_hours: string;
    is_open_now: boolean;
  };
  items: GroupItem[];
  per_person_totals: Record<string, number>;
  total: number;
  item_count: number;
}

interface MenuDish {
  id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  rating: number;
}

export default function GroupOrderPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const code = params?.code ?? "";

  const [user, setUser] = useState<HeaderUser | null>(null);
  const [group, setGroup] = useState<GroupOrderData | null>(null);
  const [menu, setMenu] = useState<MenuDish[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [friendName, setFriendName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadGroup = useCallback(async () => {
    try {
      const [gRes, meRes] = await Promise.all([
        fetch(`/api/group-orders/${code}`, { cache: "no-store" }),
        fetch("/api/auth/me", { cache: "no-store" }),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setUser(me.user);
        setFriendName((prev) => prev || me.user.profile.name);
      }
      if (!gRes.ok) {
        const err = await gRes.json();
        setError(err?.error?.message ?? "Group order not found.");
        return;
      }
      const data = await gRes.json();
      setGroup(data.group_order);
      setMenu(data.menu ?? []);
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void loadGroup();
    const timer = setInterval(() => void loadGroup(), 5000);
    return () => clearInterval(timer);
  }, [loadGroup]);

  const addItem = async (dish: MenuDish) => {
    const name = friendName.trim();
    if (!name) {
      setStatusMsg("Enter your name first so everyone knows who picked what.");
      return;
    }
    setBusyId(dish.id);
    setStatusMsg(null);
    const existingQty =
      group?.items.find((i) => i.participant_name === name && i.dish_id === dish.id)
        ?.quantity ?? 0;

    try {
      const res = await fetch(`/api/group-orders/${code}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participant_name: name,
          dish_id: dish.id,
          quantity: existingQty + 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data?.error?.message ?? "Could not add item.");
      } else {
        setGroup(data.group_order);
        setStatusMsg(`Added ${dish.name} for ${name}!`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleImport = async () => {
    setImporting(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/group-orders/${code}/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replace_cart: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data?.error?.message ?? "Could not import group order.");
        return;
      }
      const skippedCount = Array.isArray(data.skipped) ? data.skipped.length : 0;
      if (skippedCount > 0) {
        setStatusMsg(
          `Imported into your bag (${skippedCount} item(s) skipped due to your diet/allergens). Redirecting...`
        );
        setTimeout(() => router.push("/"), 1500);
      } else {
        router.push("/");
      }
    } finally {
      setImporting(false);
    }
  };

  const copyLink = () => {
    void navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-cream">
        <AppHeader user={user} />
        <div className="p-16 text-center text-sm text-muted">Loading group order...</div>
      </div>
    );
  }

  if (error || !group) {
    return (
      <div className="min-h-screen bg-cream">
        <AppHeader user={user} />
        <div className="mx-auto max-w-md px-4 py-20 text-center">
          <h1 className="text-xl font-extrabold text-ink">Group order not found</h1>
          <p className="mt-2 text-sm text-muted">{error}</p>
          <Link
            href="/"
            className="mt-5 inline-flex rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-cream"
          >
            Back to Twiggy
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream">
      <AppHeader user={user} />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-line bg-surface p-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-bold text-brand">
                <Users className="size-3.5" /> Group Order
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  group.status === "OPEN"
                    ? "bg-veg/10 text-veg"
                    : "bg-stone-100 text-muted"
                }`}
              >
                {group.status}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink">
              {group.title}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
              <span className="font-semibold text-ink">{group.restaurant.name}</span>
              <span>·</span>
              <span>{group.restaurant.cuisine}</span>
              <span>·</span>
              <RatingBadge rating={group.restaurant.rating} />
            </div>
          </div>

          <button
            type="button"
            onClick={copyLink}
            className="inline-flex items-center gap-2 rounded-2xl border border-line bg-cream px-4 py-2.5 text-sm font-bold text-ink transition hover:border-brand/40"
          >
            {copied ? <Check className="size-4 text-veg" /> : <Copy className="size-4" />}
            {copied ? "Link copied!" : "Copy share link"}
          </button>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* Menu column */}
          <section className="space-y-4 rounded-3xl border border-line bg-surface p-5 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-bold text-muted" htmlFor="friend-name">
                Your name
              </label>
              <input
                id="friend-name"
                type="text"
                value={friendName}
                onChange={(e) => setFriendName(e.target.value)}
                placeholder="Enter your name (e.g. Priya)"
                className="flex-1 rounded-xl border border-line bg-cream px-3.5 py-2 text-sm font-medium outline-none focus:border-brand focus:bg-surface"
              />
            </div>

            {statusMsg && (
              <div className="rounded-xl bg-brand/10 px-3.5 py-2 text-xs font-semibold text-ink">
                {statusMsg}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              {menu.map((dish) => (
                <div
                  key={dish.id}
                  className="flex flex-col justify-between rounded-2xl border border-line bg-cream/40 p-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <VegMark vegType={dish.veg_type} />
                        <h3 className="text-sm font-bold text-ink">{dish.name}</h3>
                      </div>
                      <span className="shrink-0 text-sm font-extrabold tabular-nums text-ink">
                        ₹{dish.price}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-muted">
                      <span>★ {dish.rating.toFixed(1)}</span>
                      {dish.jain_friendly && (
                        <span className="font-bold text-veg">· Jain</span>
                      )}
                      {dish.allergens.length > 0 && (
                        <span>· Contains {dish.allergens.join(", ")}</span>
                      )}
                    </div>
                  </div>
                  {group.status === "OPEN" && (
                    <button
                      type="button"
                      disabled={busyId === dish.id}
                      onClick={() => void addItem(dish)}
                      className="mt-3 inline-flex w-full items-center justify-center gap-1 rounded-xl border border-veg/30 bg-veg/5 py-2 text-xs font-extrabold text-veg transition hover:bg-veg hover:text-surface disabled:opacity-50"
                    >
                      <Plus className="size-3.5" />
                      {busyId === dish.id ? "Adding..." : "Add for me"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Shared bag summary */}
          <aside className="flex h-fit flex-col gap-4 rounded-3xl border border-line bg-surface p-5 shadow-sm lg:sticky lg:top-22">
            <div className="flex items-center gap-2 font-extrabold text-ink">
              <ShoppingBag className="size-4 text-brand" />
              <span>Shared Bag</span>
              <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs text-brand">
                {group.item_count}
              </span>
            </div>

            {group.items.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted">
                No items added yet. Share this link with friends to start!
              </p>
            ) : (
              <>
                <ul className="divide-y divide-line text-sm">
                  {group.items.map((it) => (
                    <li
                      key={`${it.participant_name}-${it.dish_id}`}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <VegMark vegType={it.veg_type} />
                          <span className="truncate font-bold text-ink">{it.name}</span>
                        </div>
                        <div className="pl-5 text-xs text-muted">
                          {it.participant_name} · qty {it.quantity}
                        </div>
                      </div>
                      <span className="shrink-0 font-bold tabular-nums text-ink">
                        ₹{it.line_total}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="rounded-2xl bg-cream p-3.5 text-xs">
                  <div className="mb-1.5 font-bold uppercase tracking-wide text-muted">
                    Per-person split
                  </div>
                  {Object.entries(group.per_person_totals).map(([person, amt]) => (
                    <div key={person} className="flex justify-between py-0.5 text-ink">
                      <span className="font-semibold">{person}</span>
                      <span className="font-bold tabular-nums">₹{amt}</span>
                    </div>
                  ))}
                  <div className="mt-2 flex justify-between border-t border-dashed border-line pt-2 text-sm font-extrabold text-ink">
                    <span>Total</span>
                    <span className="tabular-nums">₹{group.total}</span>
                  </div>
                </div>
              </>
            )}

            {user && group.status === "OPEN" && group.items.length > 0 && (
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleImport()}
                className="w-full rounded-2xl bg-linear-to-r from-brand to-coral py-3 text-sm font-extrabold text-surface shadow-md shadow-coral/20 transition hover:brightness-105 disabled:opacity-50"
              >
                {importing ? "Checking guardrails & importing..." : "Import into My Bag"}
              </button>
            )}
            {!user && (
              <p className="text-center text-[11px] text-muted">
                The host can import this bag &amp; confirm once everyone finishes adding.
              </p>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
