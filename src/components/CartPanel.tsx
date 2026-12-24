"use client";

import { useState } from "react";
import { AlertTriangle, Clock, MapPin, Minus, Plus, ShieldCheck, ShoppingBag, Trash2 } from "lucide-react";
import type { TrackedOrder } from "./LiveOrderCard";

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
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [highValueStep, setHighValueStep] = useState(false);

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
        setActionError(data?.error?.message ?? "Unable to update cart.");
      }
      await onCartChanged();
    } catch {
      setActionError("Network error while updating cart.");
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
      setActionError("Network error while generating preview.");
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
      setActionError("Network error while confirming order.");
    } finally {
      setBusy(false);
    }
  };

  const conf = cart?.active_confirmation;
  const needsSecondConfirm =
    Boolean(conf?.requires_extra_confirmation) &&
    (highValueStep || Boolean(conf?.awaiting_high_value_confirm));

  return (
    <aside className="flex h-full flex-col overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3.5">
        <div className="flex items-center gap-2 font-bold text-stone-900">
          <ShoppingBag className="h-4 w-4 text-orange-500" />
          <span>Your Bag</span>
          {cart && cart.item_count > 0 && (
            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-700">
              {cart.item_count}
            </span>
          )}
        </div>
        {cart && cart.items.length > 0 && (
          <button
            type="button"
            onClick={clearAll}
            disabled={busy}
            className="inline-flex items-center gap-1 text-xs font-medium text-stone-400 transition hover:text-red-600"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        {loading && !cart ? (
          <div className="py-10 text-center text-sm text-stone-400">Loading cart...</div>
        ) : !cart || cart.items.length === 0 ? (
          <div className="py-12 text-center">
            <ShoppingBag className="mx-auto h-9 w-9 text-stone-200" />
            <p className="mt-2 text-sm font-semibold text-stone-600">Your bag is empty</p>
            <p className="mt-1 text-xs text-stone-400">
              Chat with Genie or browse restaurants to add dishes.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {cart.restaurant && (
              <div className="rounded-xl bg-orange-50/70 p-3">
                <div className="text-sm font-semibold text-stone-900">
                  {cart.restaurant.name}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-stone-600">
                  <span>{cart.restaurant.cuisine}</span>
                  <span>•</span>
                  <span>★ {cart.restaurant.rating}</span>
                  <span>•</span>
                  <span
                    className={
                      cart.restaurant.is_open_now ? "text-emerald-700" : "text-red-600"
                    }
                  >
                    {cart.restaurant.is_open_now ? "Open" : "Closed"}
                  </span>
                </div>
              </div>
            )}

            {Object.keys(cart.constraints ?? {}).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(cart.constraints).map(([k, v]) => (
                  <span
                    key={k}
                    className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600"
                  >
                    {k}: {Array.isArray(v) ? v.join(", ") : String(v)}
                  </span>
                ))}
              </div>
            )}

            <ul className="divide-y divide-stone-100">
              {cart.items.map((item) => (
                <li key={item.dish_id} className="py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-block h-2.5 w-2.5 rounded-sm border ${
                            item.veg_type === "veg"
                              ? "border-emerald-600 bg-emerald-500"
                              : item.veg_type === "egg"
                                ? "border-amber-600 bg-amber-400"
                                : "border-red-600 bg-red-500"
                          }`}
                        />
                        <span className="truncate text-sm font-medium text-stone-900">
                          {item.name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-stone-500">
                        ₹{item.unit_price} each • Spice {item.spice_level}/5
                        {item.jain_friendly ? " • Jain" : ""}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="text-sm font-semibold text-stone-900">
                        ₹{item.line_total}
                      </span>
                      <div className="inline-flex items-center rounded-lg border border-stone-200 bg-white">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                          className="p-1 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-6 text-center text-xs font-semibold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={busy || item.quantity >= 50}
                          onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                          className="p-1 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {cart.warnings.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                {cart.warnings.map((w, idx) => (
                  <div key={idx} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {cart && cart.items.length > 0 && (
        <div className="space-y-3 border-t border-stone-100 bg-stone-50/70 p-4">
          <div className="space-y-1 text-xs text-stone-600">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> ETA
              </span>
              <span className="font-medium text-stone-800">
                {cart.eta_minutes !== null ? `${cart.eta_minutes} min` : "—"}
              </span>
            </div>
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex shrink-0 items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> To
              </span>
              <span className="text-right text-stone-700">{cart.address}</span>
            </div>
            <div className="flex items-center justify-between border-t border-stone-200/80 pt-2 text-base font-bold text-stone-900">
              <span>Payable Total</span>
              <span>₹{cart.total}</span>
            </div>
          </div>

          {actionError && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {actionError}
            </div>
          )}

          {!conf ? (
            <button
              type="button"
              disabled={busy}
              onClick={handlePreview}
              className="w-full rounded-full bg-stone-900 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-stone-800 disabled:opacity-50"
            >
              {busy ? "Preparing summary..." : "Review Order"}
            </button>
          ) : needsSecondConfirm ? (
            <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-3">
              <p className="text-xs font-medium text-amber-900">
                Your order is ₹{conf.total} (over ₹2,000). Please confirm once more to place it.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleConfirm(true)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 py-3 text-sm font-bold text-white shadow-sm transition hover:brightness-105 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                {busy ? "Placing..." : `Confirm & Pay ₹${conf.total}`}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleConfirm(false)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 py-3 text-sm font-bold text-white shadow-md shadow-orange-500/20 transition hover:brightness-105 disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              {busy
                ? "Placing order..."
                : conf.requires_extra_confirmation
                  ? `Review Large Order (₹${conf.total})`
                  : `Place Order • ₹${conf.total}`}
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
