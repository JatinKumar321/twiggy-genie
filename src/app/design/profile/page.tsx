import type { Metadata } from "next";
import { ProfileSettings } from "@/components/design/ProfileSettings";

export const metadata: Metadata = {
  title: "Profile & settings — Twiggy",
};

export default function DesignProfilePage() {
  return <ProfileSettings />;
}
