"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package } from "lucide-react";
import { AppHeader, type HeaderUser } from "@/components/AppHeader";
import { LiveOrderCard, type TrackedOrder } from "@/components/LiveOrderCard";

export default function OrdersPage() {
  const router = useRouter();
  const [user, setUser] = useState<HeaderUser | null>(null);
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async () => {
    const meRes = await fetch("/api/auth/me", { cache: "no-store" });
    if (meRes.status === 401) {
      router.push("/login");
      return;
    }
    const me = await meRes.json();
    setUser(me.user);

    const res = await fetch("/api/orders", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders ?? []);
    }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  return (
    <div className="min-h-screen bg-[#fffbf7]">
      <AppHeader user={user} />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">Your Orders</h1>
            <p className="text-sm text-stone-500">
              Live status updates pushed via SSE. Cancel allowed in PLACED or ACCEPTED.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-full bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
          >
            New Order
          </Link>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-stone-400">Loading orders...</div>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-12 text-center shadow-sm">
            <Package className="mx-auto h-10 w-10 text-stone-200" />
            <p className="mt-3 text-sm font-medium text-stone-600">No orders yet</p>
            <p className="mt-1 text-xs text-stone-400">
              Head to Genie Chat to place your first safe order.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((o) => (
              <LiveOrderCard
                key={o.id}
                initialOrder={o}
                onCancelled={(updated) =>
                  setOrders((prev) =>
                    prev.map((x) => (x.id === updated.id ? updated : x))
                  )
                }
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
