"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Clock, MapPin, XCircle } from "lucide-react";

export interface TrackedOrder {
  id: string;
  status: "PLACED" | "ACCEPTED" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
  can_cancel: boolean;
  restaurant: { id: string; name: string; city: string; cuisine: string };
  items: Array<{ dish_id: string; name: string; unit_price: number; quantity: number; line_total: number }>;
  total: number;
  eta_minutes: number;
  address: string;
  warnings: string[];
  placed_at: string;
  cancelled_at: string | null;
  step_seconds: number;
}

const STEPS = [
  { key: "PLACED", label: "Placed" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "PREPARING", label: "Preparing" },
  { key: "OUT_FOR_DELIVERY", label: "On the way" },
  { key: "DELIVERED", label: "Delivered" },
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
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-stone-900">{order.restaurant.name}</h3>
            {live && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                Live updates
              </span>
            )}
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-stone-400">{order.id}</p>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
            isCancelled
              ? "bg-red-50 text-red-700"
              : order.status === "DELIVERED"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-orange-50 text-orange-700"
          }`}
        >
          {isCancelled ? (
            <XCircle className="h-3.5 w-3.5" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
          {order.status.replaceAll("_", " ")}
        </span>
      </div>

      {!isCancelled && (
        <div className="mt-4 grid grid-cols-5 gap-1.5">
          {STEPS.map((step, idx) => {
            const done = idx <= currentIdx;
            return (
              <div key={step.key} className="text-center">
                <div
                  className={`h-1.5 rounded-full transition-all ${
                    done ? "bg-orange-600" : "bg-stone-200"
                  }`}
                />
                <div
                  className={`mt-1 text-[10px] font-medium ${
                    done ? "text-orange-700" : "text-stone-400"
                  }`}
                >
                  {step.label}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-4 space-y-1 border-t border-stone-100 pt-3 text-sm text-stone-700">
        {order.items.map((item) => (
          <div key={item.dish_id} className="flex justify-between">
            <span>
              {item.quantity}x {item.name}
            </span>
            <span className="font-medium">₹{item.line_total}</span>
          </div>
        ))}
        <div className="flex justify-between border-t border-stone-100 pt-2 font-semibold text-stone-900">
          <span>Total</span>
          <span>₹{order.total}</span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> ETA {order.eta_minutes} min
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" /> {order.address}
          </span>
        </div>

        {order.can_cancel && (
          <button
            type="button"
            onClick={handleCancel}
            disabled={cancelling}
            className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-50"
          >
            {cancelling ? "Cancelling..." : "Cancel Order"}
          </button>
        )}
      </div>

      {error && (
        <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
