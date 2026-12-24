"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Code2, Loader2 } from "lucide-react";

export interface ToolTraceItem {
  toolName: string;
  state: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
}

const FRIENDLY_LABELS: Record<string, string> = {
  search_restaurants: "Searched restaurants",
  get_menu: "Checked menu",
  add_to_cart: "Updated cart",
  view_cart: "Checked cart",
  preview_order: "Prepared order preview",
  place_order: "Placed order",
  track_order: "Checked order status",
  cancel_order: "Cancelled order",
};

function humanizeSummary(toolName: string, output: unknown): string {
  if (!output || typeof output !== "object") return "Done";
  const o = output as { isError?: boolean; data?: Record<string, unknown> };
  const data = (o.data ?? output) as Record<string, unknown>;
  if (o.isError) {
    return `${String(data.message ?? data.code ?? "Blocked by safety rule")}`;
  }
  switch (toolName) {
    case "search_restaurants": {
      const n = Number(data.total_restaurants ?? 0);
      const hidden = Number(data.total_hidden_dishes ?? 0);
      if (n === 0) return "No matching open restaurants found";
      return `Found ${n} restaurant${n === 1 ? "" : "s"}${hidden ? ` (${hidden} dish${hidden === 1 ? "" : "es"} filtered out for safety)` : ""}`;
    }
    case "get_menu": {
      const dishes = Array.isArray(data.dishes) ? data.dishes.length : 0;
      const hidden = Number(data.hidden_count ?? 0);
      return `${dishes} safe dish${dishes === 1 ? "" : "es"}${hidden ? ` (${hidden} hidden by diet/allergens)` : ""}`;
    }
    case "add_to_cart":
    case "view_cart": {
      const items = Number(data.item_count ?? 0);
      const total = Number(data.total ?? 0);
      return items === 0 ? "Cart is empty" : `${items} item${items === 1 ? "" : "s"} • ₹${total}`;
    }
    case "preview_order": {
      const total = Number(data.total ?? 0);
      const eta = Number(data.eta_minutes ?? 0);
      const extra = data.requires_extra_confirmation ? " • extra confirm needed (>₹2,000)" : "";
      return `₹${total} • ~${eta} min ETA${extra}`;
    }
    case "track_order":
    case "cancel_order":
      return `Status: ${String(data.status ?? "updated").replaceAll("_", " ")}`;
    default:
      return "Done";
  }
}

export function ToolTraceGroup({ items }: { items: ToolTraceItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const [rawOpenIdx, setRawOpenIdx] = useState<number | null>(null);

  if (items.length === 0) return null;

  const anyRunning = items.some((it) => {
    const out = it.output as { isError?: boolean } | undefined;
    const isErr = it.state === "output-error" || Boolean(it.errorText) || Boolean(out?.isError);
    return !(it.state === "output-available" || it.state === "result" || isErr);
  });
  const anyError = items.some((it) => {
    const out = it.output as { isError?: boolean } | undefined;
    return it.state === "output-error" || Boolean(it.errorText) || Boolean(out?.isError);
  });

  const latest = items[items.length - 1]!;
  const headerLabel = anyRunning
    ? `${FRIENDLY_LABELS[latest.toolName] ?? latest.toolName}...`
    : `${items.length} step${items.length === 1 ? "" : "s"} checked`;

  return (
    <div className="mb-2.5 rounded-xl border border-stone-200/80 bg-white/90 text-xs">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-stone-600 transition hover:text-stone-900"
      >
        <div className="flex min-w-0 items-center gap-2">
          {anyRunning ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-orange-600" />
          ) : anyError ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          )}
          <span className="truncate font-medium">{headerLabel}</span>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-stone-400">
          {expanded ? "Hide" : "Show steps"}
          {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </span>
      </button>

      {expanded && (
        <ul className="divide-y divide-stone-100 border-t border-stone-100 px-3 py-1.5">
          {items.map((item, idx) => {
            const outputObj =
              item.output && typeof item.output === "object"
                ? (item.output as { isError?: boolean; data?: unknown })
                : null;
            const isErr =
              item.state === "output-error" ||
              Boolean(item.errorText) ||
              Boolean(outputObj?.isError);
            const isDone =
              item.state === "output-available" || item.state === "result" || isErr;
            const showRaw = rawOpenIdx === idx;

            return (
              <li key={idx} className="py-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {!isDone ? (
                        <Loader2 className="h-3 w-3 animate-spin text-orange-600" />
                      ) : isErr ? (
                        <AlertTriangle className="h-3 w-3 text-amber-600" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                      )}
                      <span className="font-medium text-stone-800">
                        {FRIENDLY_LABELS[item.toolName] ?? item.toolName}
                      </span>
                    </div>
                    <p className="mt-0.5 pl-4 text-[11px] text-stone-500">
                      {item.errorText ||
                        (isDone ? humanizeSummary(item.toolName, item.output) : "Working...")}
                    </p>
                  </div>

                  {isDone && (
                    <button
                      type="button"
                      onClick={() => setRawOpenIdx(showRaw ? null : idx)}
                      title="Toggle developer JSON"
                      className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
                    >
                      <Code2 className="h-3 w-3" />
                      {showRaw ? "Hide JSON" : "JSON"}
                    </button>
                  )}
                </div>

                {showRaw && (
                  <div className="mt-2 space-y-1.5 rounded-lg bg-stone-50 p-2 font-mono text-[10px] text-stone-700">
                    {item.input !== undefined && (
                      <div>
                        <div className="mb-0.5 font-sans font-semibold uppercase tracking-wide text-stone-400">
                          {item.toolName} input
                        </div>
                        <pre className="max-h-32 overflow-auto">
                          {JSON.stringify(item.input, null, 2)}
                        </pre>
                      </div>
                    )}
                    {item.output !== undefined && (
                      <div>
                        <div className="mb-0.5 font-sans font-semibold uppercase tracking-wide text-stone-400">
                          output
                        </div>
                        <pre className="max-h-48 overflow-auto">
                          {JSON.stringify(outputObj?.data ?? item.output, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
