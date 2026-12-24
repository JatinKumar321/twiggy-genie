import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Twiggy — Order food you love, safely",
  description:
    "Discover top-rated restaurants across 6 Indian cities and order in seconds with Genie, your personal food concierge.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-screen bg-[#faf7f4] font-sans text-stone-900 antialiased">
        {children}
      </body>
    </html>
  );
}
