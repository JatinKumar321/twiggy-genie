"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Loader2, Wrench } from "lucide-react";

interface ToolTraceProps {
  toolName: string;
  state: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
}

function summarizeOutput(toolName: string, output: unknown): string {
  if (!output || typeof output !== "object") return "";
  const o = output as { isError?: boolean; data?: Record<string, unknown> };
  const data = (o.data ?? output) as Record<string, unknown>;
  if (o.isError) {
    return `${String(data.code ?? "ERROR")}: ${String(data.message ?? "Blocked")}`;
  }
  switch (toolName) {
    case "search_restaurants": {
      const n = Number(data.total_restaurants ?? 0);
      const hidden = Number(data.total_hidden_dishes ?? 0);
      return `${n} restaurant(s) found${hidden ? `, ${hidden} dish(es) hidden by policy` : ""}`;
    }
    case "get_menu": {
      const dishes = Array.isArray(data.dishes) ? data.dishes.length : 0;
      const hidden = Number(data.hidden_count ?? 0);
      return `${dishes} safe dish(es), ${hidden} hidden`;
    }
    case "add_to_cart":
    case "view_cart": {
      const items = Number(data.item_count ?? 0);
      const total = Number(data.total ?? 0);
      return `${items} item(s) • ₹${total}`;
    }
    case "preview_order": {
      const total = Number(data.total ?? 0);
      const eta = Number(data.eta_minutes ?? 0);
      const extra = data.requires_extra_confirmation ? " • >₹2,000 extra confirm" : "";
      return `Preview ready • ₹${total} • ${eta} min${extra}`;
    }
    case "track_order":
    case "cancel_order":
      return `Status: ${String(data.status ?? "unknown")}`;
    default:
      return "Completed";
  }
}

export function ToolTrace({ toolName, state, input, output, errorText }: ToolTraceProps) {
  const [open, setOpen] = useState(false);

  const outputObj =
    output && typeof output === "object"
      ? (output as { isError?: boolean; data?: unknown })
      : null;
  const isError =
    state === "output-error" || Boolean(errorText) || Boolean(outputObj?.isError);
  const isDone = state === "output-available" || state === "result" || isError;

  const summary = isDone ? summarizeOutput(toolName, output) : "Running...";

  return (
    <div
      className={`my-1.5 rounded-xl border text-xs transition ${
        isError
          ? "border-amber-200 bg-amber-50/70"
          : "border-stone-200 bg-stone-50/80"
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
      >
        <div className="flex min-w-0 items-center gap-2">
          {!isDone ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-orange-600" />
          ) : isError ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          )}
          <span className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-stone-700 ring-1 ring-stone-200">
            <Wrench className="h-2.5 w-2.5" />
            {toolName}
          </span>
          <span className="truncate text-stone-600">{errorText || summary}</span>
        </div>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-stone-400" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-stone-400" />
        )}
      </button>

      {open && (
        <div className="space-y-2 border-t border-stone-200/80 px-3 py-2 font-mono text-[11px]">
          {input !== undefined && (
            <div>
              <div className="mb-0.5 font-sans text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                Input
              </div>
              <pre className="max-h-36 overflow-auto rounded bg-white p-2 text-stone-700 ring-1 ring-stone-200/70">
                {JSON.stringify(input, null, 2)}
              </pre>
            </div>
          )}
          {output !== undefined && (
            <div>
              <div className="mb-0.5 font-sans text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                Output
              </div>
              <pre className="max-h-56 overflow-auto rounded bg-white p-2 text-stone-700 ring-1 ring-stone-200/70">
                {JSON.stringify(outputObj?.data ?? output, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
