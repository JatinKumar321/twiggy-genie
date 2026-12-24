"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Clock,
  MapPin,
  Minus,
  Plus,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import type { TrackedOrder } from "./LiveOrderCard";
import { VegMark } from "./ui-primitives";

export interface CartState {
  cart_id: string;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
    open_hours: string;
    is_open: boolean;
    is_open_now: boolean;
    open_status_reason?: string;
  } | null;
  items: Array<{
    dish_id: string;
    name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
    veg_type: "veg" | "egg" | "nonveg";
    jain_friendly: boolean;
    spice_level: number;
    allergens: string[];
  }>;
  item_count: number;
  total: number;
  eta_minutes: number | null;
  address: string;
  constraints: Record<string, unknown>;
  warnings: string[];
  requires_extra_confirmation: boolean;
  exceeds_profile_budget: boolean;
  active_confirmation: {
    confirmation_id: string;
    expires_at: string;
    requires_extra_confirmation: boolean;
    awaiting_high_value_confirm: boolean;
    total: number;
  } | null;
}

export function CartPanel({
  cart,
  loading,
  onCartChanged,
  onOrderPlaced,
}: {
  cart: CartState | null;
  loading: boolean;
  onCartChanged: () => Promise<void>;
  onOrderPlaced: (order: TrackedOrder) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [highValueStep, setHighValueStep] = useState(false);

  const startGroupOrder = async () => {
    if (!cart?.restaurant) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch("/api/group-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurant_id: cart.restaurant.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data?.error?.message ?? "Could not start group order.");
        return;
      }
      router.push(`/group/${data.group_order.code}`);
    } finally {
      setBusy(false);
    }
  };

  const updateQty = async (dishId: string, nextQty: number) => {
    setBusy(true);
    setActionError(null);
    setHighValueStep(false);
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dish_id: dishId, quantity: nextQty, mode: "set" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data?.error?.message ?? "Unable to update bag.");
      }
      await onCartChanged();
    } catch {
      setActionError("Network error while updating bag.");
    } finally {
      setBusy(false);
    }
  };

  const clearAll = async () => {
    setBusy(true);
    setActionError(null);
    setHighValueStep(false);
    try {
      await fetch("/api/cart", { method: "DELETE" });
      await onCartChanged();
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async () => {
    setBusy(true);
    setActionError(null);
    setHighValueStep(false);
    try {
      const res = await fetch("/api/order/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data?.error?.message ?? "Preview failed.");
      }
      await onCartChanged();
    } catch {
      setActionError("Network error while preparing summary.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async (confirmHighValue = false) => {
    const confId = cart?.active_confirmation?.confirmation_id;
    if (!confId) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch("/api/order/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          confirmation_id: confId,
          confirm_high_value: confirmHighValue,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data?.error?.message ?? "Order confirmation failed.");
        await onCartChanged();
        return;
      }
      if (data.requires_high_value_confirm) {
        setHighValueStep(true);
        await onCartChanged();
        return;
      }
      if (data.order) {
        setHighValueStep(false);
        onOrderPlaced(data.order as TrackedOrder);
        await onCartChanged();
      }
    } catch {
      setActionError("Network error while placing order.");
    } finally {
      setBusy(false);
    }
  };

  const conf = cart?.active_confirmation;
  const needsSecondConfirm =
    Boolean(conf?.requires_extra_confirmation) &&
    (highValueStep || Boolean(conf?.awaiting_high_value_confirm));

  return (
    <aside
      id="bag"
      aria-label="Your bag"
      className="flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-sm"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <div className="flex items-center gap-2 font-extrabold text-ink">
          <ShoppingBag className="size-4 text-brand" aria-hidden="true" />
          <span>Your Bag</span>
          {cart && cart.item_count > 0 && (
            <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-bold text-brand">
              {cart.item_count}
            </span>
          )}
        </div>
        {cart && cart.items.length > 0 && (
          <button
            type="button"
            onClick={clearAll}
            disabled={busy}
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted transition hover:text-coral"
          >
            <Trash2 className="size-3.5" /> Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {loading && !cart ? (
          <div className="py-10 text-center text-sm text-muted">Loading bag...</div>
        ) : !cart || cart.items.length === 0 ? (
          <div className="py-12 text-center">
            <div className="relative mx-auto size-24">
              <img
                src="/media/biryani.jpg"
                alt="Warm bowl of biryani waiting to be ordered"
                className="size-24 rounded-full object-cover shadow-md ring-4 ring-cream"
              />
              <span className="absolute -right-1 -bottom-1 flex size-9 items-center justify-center rounded-full bg-linear-to-br from-brand to-coral text-surface shadow-md ring-2 ring-surface">
                <ShoppingBag className="size-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-4 text-sm font-bold text-ink">Your bag is empty</p>
            <p className="mt-1 text-xs text-muted">
              Chat with Genie or browse kitchens to add dishes.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {cart.restaurant && (
              <div className="flex items-start justify-between gap-2 rounded-2xl bg-cream p-3.5">
                <div>
                  <div className="text-sm font-extrabold text-ink">
                    {cart.restaurant.name}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>{cart.restaurant.cuisine}</span>
                    <span>·</span>
                    <span>★ {cart.restaurant.rating.toFixed(1)}</span>
                    <span>·</span>
                    <span
                      className={
                        cart.restaurant.is_open_now
                          ? "font-semibold text-veg"
                          : "font-semibold text-coral"
                      }
                    >
                      {cart.restaurant.is_open_now ? "Open now" : "Closed"}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void startGroupOrder()}
                  title="Share a link so friends can add items"
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-[11px] font-bold text-ink transition hover:border-brand/40 hover:text-brand"
                >
                  <Users className="size-3.5" /> Group
                </button>
              </div>
            )}

            {Object.keys(cart.constraints ?? {}).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(cart.constraints).map(([k, v]) => (
                  <span
                    key={k}
                    className="rounded-full border border-line bg-cream px-2.5 py-0.5 text-[11px] font-semibold text-muted"
                  >
                    {k}: {Array.isArray(v) ? v.join(", ") : String(v)}
                  </span>
                ))}
              </div>
            )}

            <ul className="divide-y divide-line">
              {cart.items.map((item) => (
                <li key={item.dish_id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <VegMark vegType={item.veg_type} />
                      <span className="truncate text-sm font-bold text-ink">
                        {item.name}
                      </span>
                    </div>
                    <div className="mt-1 pl-6 text-xs text-muted">
                      ₹{item.unit_price} each
                      {item.jain_friendly ? " · Jain" : ""}
                      {item.spice_level >= 3 ? ` · Spice ${item.spice_level}/5` : ""}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="text-sm font-extrabold tabular-nums text-ink">
                      ₹{item.line_total}
                    </span>
                    <div className="flex items-center rounded-xl border border-veg/30 bg-veg/5 text-veg">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                        aria-label={`Remove one ${item.name}`}
                        className="flex size-7 items-center justify-center rounded-l-xl hover:bg-veg/10 disabled:opacity-40"
                      >
                        <Minus className="size-3.5" aria-hidden="true" />
                      </button>
                      <span
                        className="w-6 text-center text-xs font-extrabold tabular-nums"
                        aria-live="polite"
                      >
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busy || item.quantity >= 50}
                        onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                        aria-label={`Add one ${item.name}`}
                        className="flex size-7 items-center justify-center rounded-r-xl hover:bg-veg/10 disabled:opacity-40"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {cart.warnings.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {cart.warnings.map((w, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {cart && cart.items.length > 0 && (
        <div className="space-y-3 border-t border-line bg-cream/60 p-5">
          <div className="space-y-1.5 text-xs text-muted">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5 text-brand" /> Delivery time
              </span>
              <span className="font-bold text-ink">
                {cart.eta_minutes !== null ? `~${cart.eta_minutes} min` : "—"}
              </span>
            </div>
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex shrink-0 items-center gap-1.5">
                <MapPin className="size-3.5 text-brand" /> To
              </span>
              <span className="text-right font-medium text-ink">{cart.address}</span>
            </div>
            <div className="flex items-center justify-between border-t border-dashed border-line pt-2.5 text-base font-extrabold text-ink">
              <span>To pay</span>
              <span className="tabular-nums">₹{cart.total}</span>
            </div>
          </div>

          {actionError && (
            <div className="rounded-xl bg-coral/10 px-3 py-2 text-xs font-medium text-coral">
              {actionError}
            </div>
          )}

          {!conf ? (
            <button
              type="button"
              disabled={busy}
              onClick={handlePreview}
              className="w-full rounded-2xl bg-ink py-3.5 text-sm font-extrabold text-cream shadow-sm transition hover:bg-ink/90 disabled:opacity-50"
            >
              {busy ? "Checking order..." : "Review Order"}
            </button>
          ) : needsSecondConfirm ? (
            <div className="space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
              <div className="flex items-start gap-2 text-xs font-semibold text-amber-900">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <span>
                  This order is ₹{conf.total} (above ₹2,000). Tap again to confirm and
                  place it.
                </span>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleConfirm(true)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-brand to-coral py-3 text-sm font-extrabold text-surface shadow-lg shadow-coral/25 transition hover:brightness-105 disabled:opacity-50"
              >
                <ShieldCheck className="size-4" />
                {busy ? "Placing order..." : `Confirm high-value order · ₹${conf.total}`}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleConfirm(false)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-brand to-coral py-3.5 text-sm font-extrabold text-surface shadow-lg shadow-coral/25 transition hover:brightness-105 disabled:opacity-50"
            >
              <ShieldCheck className="size-4" />
              {busy
                ? "Placing order..."
                : conf.requires_extra_confirmation
                  ? `Place Order · ₹${conf.total}`
                  : `Place Order · ₹${conf.total}`}
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
