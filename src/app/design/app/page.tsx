import type { Metadata } from "next";
import { OrderWorkspace } from "@/components/design/OrderWorkspace";

export const metadata: Metadata = {
  title: "Order with Genie — Twiggy",
};

export default function DesignAppPage() {
  return <OrderWorkspace />;
}
