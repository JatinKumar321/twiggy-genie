"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, KeyRound, Trash2 } from "lucide-react";
import { AppHeader, type HeaderUser } from "@/components/AppHeader";

interface TokenRow {
  id: string;
  label: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<HeaderUser | null>(null);
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [addressText, setAddressText] = useState("");
  const [diet, setDiet] = useState<"veg" | "jain" | "eggetarian" | "nonveg">("veg");
  const [allergensInput, setAllergensInput] = useState("");
  const [budget, setBudget] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const [newLabel, setNewLabel] = useState("Cursor MCP");
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    const meRes = await fetch("/api/auth/me", { cache: "no-store" });
    if (meRes.status === 401) {
      router.push("/login");
      return;
    }
    const me = await meRes.json();
    setUser(me.user);
    setName(me.user.profile.name);
    setCity(me.user.profile.city);
    setAddressText(me.user.profile.addressText);
    setDiet(me.user.profile.diet);
    setAllergensInput((me.user.profile.allergens ?? []).join(", "));
    setBudget(me.user.profile.defaultBudget ? String(me.user.profile.defaultBudget) : "");

    const tokRes = await fetch("/api/tokens", { cache: "no-store" });
    if (tokRes.ok) {
      const tokData = await tokRes.json();
      setTokens(tokData.tokens ?? []);
    }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    const allergens = allergensInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        city,
        address_text: addressText,
        diet,
        allergens,
        default_budget: budget.trim() ? Math.floor(Number(budget)) : null,
      }),
    });
    if (res.ok) {
      setSaveMsg("Profile saved.");
      await loadData();
    } else {
      const err = await res.json();
      setSaveMsg(err?.error?.message ?? "Failed to save.");
    }
    setSaving(false);
  };

  const handleCreateToken = async () => {
    const res = await fetch("/api/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: newLabel.trim() || "MCP Token" }),
    });
    if (res.ok) {
      const data = await res.json();
      setFreshToken(data.token);
      setCopied(false);
      await loadData();
    }
  };

  const handleRevoke = async (id: string) => {
    await fetch(`/api/tokens/${id}`, { method: "DELETE" });
    await loadData();
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#fffbf7]">
        <AppHeader user={null} />
        <div className="p-10 text-center text-sm text-stone-400">Loading profile...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fffbf7]">
      <AppHeader user={user} />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-bold text-stone-900">Your Profile & Guardrails</h1>
          <p className="mt-1 text-sm text-stone-500">
            Changes apply immediately across Genie and external MCP clients.
          </p>

          <form onSubmit={handleSave} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">City</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-stone-700">
                Delivery Address (read-only to AI tools)
              </label>
              <input
                type="text"
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Diet</label>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value as typeof diet)}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm"
              >
                <option value="veg">Vegetarian</option>
                <option value="jain">Jain</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-veg</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">
                Default Budget (₹)
              </label>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-stone-700">
                Allergens (comma-separated: peanut, milk, wheat, cashew, prawn, fish, sesame…)
              </label>
              <input
                type="text"
                value={allergensInput}
                onChange={(e) => setAllergensInput(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center gap-3 sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-orange-600 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Profile"}
              </button>
              {saveMsg && <span className="text-xs font-medium text-emerald-700">{saveMsg}</span>}
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <KeyRound className="h-5 w-5 text-orange-600" />
            <h2 className="text-lg font-bold text-stone-900">
              External AI Apps &amp; Developer Tokens
            </h2>
            <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-600">
              Optional — not needed for Genie Chat
            </span>
          </div>
          <p className="mt-1 text-sm text-stone-500">
            Regular customers don&apos;t need to touch this — just use Genie Chat directly.
            Generate a token only if you want to connect an <strong>external</strong> AI
            assistant (like Cursor, Claude Desktop, or MCP Inspector) to your Twiggy account
            at <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">/mcp</code>.
            Tokens are stored SHA-256 hashed.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Token label"
              className="flex-1 rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={handleCreateToken}
              className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800"
            >
              Generate Token
            </button>
          </div>

          {freshToken && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs">
              <div className="font-semibold text-emerald-800">
                Copy this token now — it won&apos;t be shown again:
              </div>
              <div className="mt-2 flex items-center gap-2">
                <code className="flex-1 overflow-auto rounded bg-white px-2.5 py-1.5 font-mono text-stone-800 ring-1 ring-emerald-200">
                  {freshToken}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(freshToken);
                    setCopied(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          )}

          <ul className="mt-4 divide-y divide-stone-100">
            {tokens.length === 0 ? (
              <li className="py-4 text-center text-sm text-stone-400">No MCP tokens yet.</li>
            ) : (
              tokens.map((tok) => (
                <li key={tok.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <div className="font-medium text-stone-900">
                      {tok.label}{" "}
                      {tok.revokedAt && (
                        <span className="ml-1 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                          REVOKED
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-stone-400">
                      Created {new Date(tok.createdAt).toLocaleString()}
                      {tok.lastUsedAt
                        ? ` • Last used ${new Date(tok.lastUsedAt).toLocaleString()}`
                        : ""}
                    </div>
                  </div>
                  {!tok.revokedAt && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(tok.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Revoke
                    </button>
                  )}
                </li>
              ))
            )}
          </ul>
        </section>
      </main>
    </div>
  );
}
