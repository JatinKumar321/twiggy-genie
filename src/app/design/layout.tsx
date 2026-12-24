import type { Metadata, Viewport } from "next";
import { DesignHeader } from "@/components/design/DesignHeader";

export const metadata: Metadata = {
  title: "Twiggy Genie — Design preview",
  description:
    "UI design preview for Twiggy: Genie chat ordering, restaurant browsing, live order tracking and profile settings.",
};

export const viewport: Viewport = {
  themeColor: "#faf7f4",
};

export default function DesignLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-cream text-ink">
      <DesignHeader />
      {children}
    </div>
  );
}
