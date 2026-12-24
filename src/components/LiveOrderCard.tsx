"use client";

import { useEffect, useState } from "react";
import {
  Bike,
  Check,
  ChefHat,
  Clock,
  Home,
  MapPin,
  Receipt,
  XCircle,
} from "lucide-react";
import { LoopVideo } from "./LoopVideo";

export interface TrackedOrder {
  id: string;
  status:
    | "PLACED"
    | "ACCEPTED"
    | "PREPARING"
    | "OUT_FOR_DELIVERY"
    | "DELIVERED"
    | "CANCELLED";
  can_cancel: boolean;
  restaurant: { id: string; name: string; city: string; cuisine: string };
  items: Array<{
    dish_id: string;
    name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  total: number;
  eta_minutes: number;
  address: string;
  warnings: string[];
  placed_at: string;
  cancelled_at: string | null;
  step_seconds: number;
}

const STEPS = [
  { key: "PLACED", label: "Placed", icon: Receipt },
  { key: "ACCEPTED", label: "Accepted", icon: Check },
  { key: "PREPARING", label: "Preparing", icon: ChefHat },
  { key: "OUT_FOR_DELIVERY", label: "On the way", icon: Bike },
  { key: "DELIVERED", label: "Delivered", icon: Home },
] as const;

export function LiveOrderCard({
  initialOrder,
  onCancelled,
}: {
  initialOrder: TrackedOrder;
  onCancelled?: (updated: TrackedOrder) => void;
}) {
  const [order, setOrder] = useState<TrackedOrder>(initialOrder);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    setOrder(initialOrder);
  }, [initialOrder]);

  useEffect(() => {
    if (order.status === "DELIVERED" || order.status === "CANCELLED") {
      setLive(false);
      return;
    }

    const es = new EventSource(`/api/orders/${order.id}/stream`);
    setLive(true);

    es.addEventListener("status", (ev) => {
      try {
        const next = JSON.parse((ev as MessageEvent).data) as TrackedOrder;
        setOrder(next);
        if (next.status === "DELIVERED" || next.status === "CANCELLED") {
          setLive(false);
          es.close();
        }
      } catch {
        // ignore parse glitch
      }
    });

    es.onerror = () => {
      setLive(false);
      es.close();
    };

    return () => {
      setLive(false);
      es.close();
    };
  }, [order.id, order.status === "DELIVERED", order.status === "CANCELLED"]);

  const handleCancel = async () => {
    setCancelling(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/cancel`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not cancel order.");
      } else {
        setOrder(data);
        onCancelled?.(data);
      }
    } catch {
      setError("Network error while cancelling.");
    } finally {
      setCancelling(false);
    }
  };

  const currentIdx = STEPS.findIndex((s) => s.key === order.status);
  const isCancelled = order.status === "CANCELLED";

  return (
    <article className="overflow-hidden rounded-3xl border border-line bg-surface shadow-sm">
      {!isCancelled && order.status !== "DELIVERED" && (
        <div className="relative h-36 w-full overflow-hidden bg-ink">
          <LoopVideo
            src="/media/rider-loop.mp4"
            poster="/media/rider-poster.jpg"
            label="Delivery rider heading out at dusk"
            className="size-full object-cover"
          />
          <div className="absolute inset-0 bg-linear-to-t from-ink/70 via-ink/20 to-transparent" />
          <div className="absolute right-4 bottom-3 left-4 flex items-center justify-between gap-2 text-xs font-bold text-cream">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/70 px-3 py-1 backdrop-blur">
              <Bike className="size-3.5 text-brand" />
              {order.status === "OUT_FOR_DELIVERY"
                ? `On the way · ETA ~${order.eta_minutes} min`
                : `${order.status.replaceAll("_", " ")} · ETA ~${order.eta_minutes} min`}
            </span>
          </div>
        </div>
      )}
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-extrabold tracking-tight text-ink">
                {order.restaurant.name}
              </h3>
              {live && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-veg/10 px-2.5 py-0.5 text-[11px] font-bold text-veg">
                  <span className="size-1.5 animate-pulse rounded-full bg-veg" />
                  Live updates
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted">
              {order.restaurant.cuisine} · Order #{order.id.slice(0, 8)}
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              isCancelled
                ? "bg-coral/10 text-coral"
                : order.status === "DELIVERED"
                  ? "bg-veg/10 text-veg"
                  : "bg-brand/10 text-brand"
            }`}
          >
            {isCancelled ? (
              <XCircle className="size-3.5" />
            ) : (
              <Clock className="size-3.5" />
            )}
            {order.status.replaceAll("_", " ")}
          </span>
        </div>

        {!isCancelled && (
          <div className="relative pt-1">
            <ol className="grid grid-cols-5 gap-1">
              {STEPS.map((step, idx) => {
                const Icon = step.icon;
                const done = idx < currentIdx;
                const active = idx === currentIdx;
                return (
                  <li
                    key={step.key}
                    className="flex flex-col items-center gap-1.5 text-center"
                  >
                    <span
                      className={`flex size-9 items-center justify-center rounded-full border-2 transition-all ${
                        active
                          ? "border-coral bg-coral text-surface shadow-lg shadow-coral/25"
                          : done
                            ? "border-brand bg-brand/10 text-brand"
                            : "border-line bg-surface text-muted"
                      }`}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span
                      className={`text-[11px] font-bold leading-tight ${
                        active ? "text-ink" : done ? "text-brand" : "text-muted"
                      }`}
                    >
                      {step.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>

      <div className="grid gap-4 border-t border-line bg-cream/50 p-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h4 className="text-[11px] font-bold uppercase tracking-widest text-muted">
            Items
          </h4>
          <ul className="space-y-1.5">
            {order.items.map((item) => (
              <li
                key={item.dish_id}
                className="flex items-center justify-between gap-2 text-sm text-ink"
              >
                <span>
                  {item.name} × {item.quantity}
                </span>
                <span className="tabular-nums text-muted">₹{item.line_total}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t border-dashed border-line pt-2 text-sm font-extrabold text-ink">
            <span>Total</span>
            <span className="tabular-nums">₹{order.total}</span>
          </p>
        </div>

        <div className="flex flex-col justify-between gap-3">
          <div>
            <h4 className="text-[11px] font-bold uppercase tracking-widest text-muted">
              Delivering to
            </h4>
            <p className="mt-1.5 flex items-start gap-2 text-sm text-ink">
              <MapPin className="mt-0.5 size-4 shrink-0 text-brand" />
              <span>
                {order.address}
                <br />
                <span className="text-xs text-muted">ETA ~{order.eta_minutes} min</span>
              </span>
            </p>
          </div>

          {order.can_cancel && (
            <button
              type="button"
              onClick={handleCancel}
              disabled={cancelling}
              className="w-fit rounded-xl border border-coral/30 px-3.5 py-2 text-xs font-bold text-coral transition hover:bg-coral/5 disabled:opacity-50"
            >
              {cancelling ? "Cancelling..." : "Cancel order"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="border-t border-coral/20 bg-coral/5 px-5 py-2.5 text-xs font-medium text-coral">
          {error}
        </p>
      )}
    </article>
  );
}
