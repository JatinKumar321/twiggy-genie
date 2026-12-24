import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import {
  wrapLanguageModel,
  type LanguageModel,
  type LanguageModelMiddleware,
} from "ai";

export type SupportedProvider = "google" | "openai" | "groq" | "openrouter";

export interface LlmConfig {
  provider: SupportedProvider;
  model: string;
  fallbackProvider?: SupportedProvider;
  fallbackModel?: string;
}

export function getLlmConfig(): LlmConfig {
  const rawProvider = (process.env.LLM_PROVIDER ?? "google").toLowerCase().trim();
  const provider: SupportedProvider =
    rawProvider === "openai" || rawProvider === "groq" || rawProvider === "openrouter"
      ? rawProvider
      : "google";

  const defaultModels: Record<SupportedProvider, string> = {
    google: "gemini-3-flash-preview",
    openai: "gpt-4o-mini",
    groq: "llama-3.3-70b-versatile",
    openrouter: "google/gemini-3-flash-preview",
  };

  const model = process.env.LLM_MODEL?.trim() || defaultModels[provider];

  const rawFallbackModel = process.env.LLM_FALLBACK_MODEL;
  // Empty string explicitly disables fallback; unset defaults to gemini-3.5-flash-lite for google preview
  const fallbackModel =
    rawFallbackModel !== undefined
      ? rawFallbackModel.trim() || undefined
      : provider === "google" && model !== "gemini-3.5-flash-lite"
        ? "gemini-3.5-flash-lite"
        : undefined;

  const rawFallbackProvider = process.env.LLM_FALLBACK_PROVIDER?.toLowerCase().trim();
  const fallbackProvider: SupportedProvider | undefined = fallbackModel
    ? rawFallbackProvider === "openai" ||
      rawFallbackProvider === "groq" ||
      rawFallbackProvider === "openrouter" ||
      rawFallbackProvider === "google"
      ? rawFallbackProvider
      : provider
    : undefined;

  return { provider, model, fallbackProvider, fallbackModel };
}

function buildRawModel(provider: SupportedProvider, model: string) {
  switch (provider) {
    case "google": {
      const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
      if (!apiKey) {
        throw new Error(
          "GOOGLE_GENERATIVE_AI_API_KEY is missing. Add it to .env (or Vercel environment variables)."
        );
      }
      return createGoogleGenerativeAI({ apiKey })(model);
    }
    case "openai": {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) throw new Error("OPENAI_API_KEY is missing.");
      return createOpenAI({ apiKey })(model);
    }
    case "groq": {
      const apiKey = process.env.GROQ_API_KEY;
      if (!apiKey) throw new Error("GROQ_API_KEY is missing.");
      return createOpenAI({ apiKey, baseURL: "https://api.groq.com/openai/v1" })(model);
    }
    case "openrouter": {
      const apiKey = process.env.OPENROUTER_API_KEY;
      if (!apiKey) throw new Error("OPENROUTER_API_KEY is missing.");
      return createOpenAI({ apiKey, baseURL: "https://openrouter.ai/api/v1" })(model);
    }
  }
}

export function isTransientProviderError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as { statusCode?: number; name?: string; message?: string };
  if (anyErr.statusCode === 503 || anyErr.statusCode === 502 || anyErr.statusCode === 504) {
    return true;
  }
  const msg = `${anyErr.name ?? ""} ${anyErr.message ?? String(err)}`;
  return /503|502|504|unavailable|high demand|overloaded|time(d )?out|TimeoutError|ETIMEDOUT|ECONNRESET|service unavailable/i.test(
    msg
  );
}

export interface FallbackEvent {
  primaryModel: string;
  fallbackModel: string;
  mode: "generate" | "stream";
  reason: string;
}

/**
 * Wraps a primary LanguageModel with per-step failover to a fallback model
 * ONLY on transient provider errors (503, 502, 504, timeout).
 *
 * CRITICAL SAFETY GUARANTEE: Because failover happens inside `wrapGenerate` / `wrapStream`
 * at the SINGLE LLM-call boundary, any side-effecting tool calls (e.g. `add_to_cart`,
 * `cancel_order`) completed in earlier steps of `generateText`/`streamText` are already
 * recorded in `params.prompt` and are NEVER replayed!
 */
type LanguageModelV4Like = Extract<
  Parameters<typeof wrapLanguageModel>[0]["model"],
  { specificationVersion: "v4" }
>;

export function wrapWithPerStepFallback(
  primary: LanguageModelV4Like,
  fallback: LanguageModelV4Like,
  options?: {
    primaryLabel?: string;
    fallbackLabel?: string;
    stepTimeoutMs?: number;
    onFallback?: (event: FallbackEvent) => void;
  }
): LanguageModel {
  const primaryLabel = options?.primaryLabel ?? "primary";
  const fallbackLabel = options?.fallbackLabel ?? "fallback";
  const stepTimeoutMs = options?.stepTimeoutMs ?? 25_000;

  const middleware: LanguageModelMiddleware = {
    specificationVersion: "v4",
    wrapGenerate: async ({ doGenerate, params }) => {
      try {
        return await doGenerate();
      } catch (err) {
        if (!isTransientProviderError(err)) throw err;
        // Never swallow an explicit user cancellation
        if (params.abortSignal?.aborted) throw err;
        const reason = err instanceof Error ? err.message.slice(0, 160) : String(err).slice(0, 160);
        options?.onFallback?.({
          primaryModel: primaryLabel,
          fallbackModel: fallbackLabel,
          mode: "generate",
          reason,
        });
        return await fallback.doGenerate({
          ...params,
          abortSignal: params.abortSignal ?? AbortSignal.timeout(stepTimeoutMs),
        });
      }
    },
    wrapStream: async ({ doStream, params }) => {
      try {
        return await doStream();
      } catch (err) {
        if (!isTransientProviderError(err)) throw err;
        if (params.abortSignal?.aborted) throw err;
        const reason = err instanceof Error ? err.message.slice(0, 160) : String(err).slice(0, 160);
        options?.onFallback?.({
          primaryModel: primaryLabel,
          fallbackModel: fallbackLabel,
          mode: "stream",
          reason,
        });
        return await fallback.doStream({
          ...params,
          abortSignal: params.abortSignal ?? AbortSignal.timeout(stepTimeoutMs),
        });
      }
    },
  };

  return wrapLanguageModel({
    model: primary,
    middleware,
  });
}

export function getLanguageModel(
  override?: Partial<LlmConfig> & {
    disableFallback?: boolean;
    onFallback?: (event: FallbackEvent) => void;
  }
): LanguageModel {
  const base = getLlmConfig();
  const provider = override?.provider ?? base.provider;
  const model = override?.model ?? base.model;
  const primary = buildRawModel(provider, model);

  if (override?.disableFallback) {
    return primary;
  }

  const fallbackModel = override?.fallbackModel ?? base.fallbackModel;
  const fallbackProvider = override?.fallbackProvider ?? base.fallbackProvider ?? provider;

  if (!fallbackModel || (fallbackModel === model && fallbackProvider === provider)) {
    return primary;
  }

  const fallback = buildRawModel(fallbackProvider, fallbackModel);
  return wrapWithPerStepFallback(primary, fallback, {
    primaryLabel: `${provider}:${model}`,
    fallbackLabel: `${fallbackProvider}:${fallbackModel}`,
    onFallback: override?.onFallback,
  });
}

/**
 * Estimates USD cost based on official ai.google.dev/gemini-api/docs/pricing rates (per 1M tokens):
 * - gemini-3-flash-preview:   $0.50 input / $3.00 output (text/image/video, thinking included)
 * - gemini-3.5-flash-lite:    $0.30 input / $2.50 output
 * - gemini-3.8-flash:         $0.75 input / $3.75 output (intro through 2026-12-31);
 *                             $1.50 input / $7.50 output (standard from 2027-01-01)
 * - gpt-4o-mini:              $0.15 input / $0.60 output
 * Returns null for unrecognized models so we never fabricate costs.
 */
export function estimateLlmCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
  atDate: Date = new Date()
): number | null {
  const m = model.toLowerCase();
  if (m.includes("gemini-3-flash-preview")) {
    return (inputTokens / 1_000_000) * 0.5 + (outputTokens / 1_000_000) * 3.0;
  }
  if (m.includes("gemini-3.5-flash-lite")) {
    return (inputTokens / 1_000_000) * 0.3 + (outputTokens / 1_000_000) * 2.5;
  }
  if (m.includes("gemini-3.8-flash")) {
    const isIntro = atDate.getTime() < new Date("2027-01-01T00:00:00Z").getTime();
    const inRate = isIntro ? 0.75 : 1.5;
    const outRate = isIntro ? 3.75 : 7.5;
    return (inputTokens / 1_000_000) * inRate + (outputTokens / 1_000_000) * outRate;
  }
  if (m.includes("gpt-4o-mini")) {
    return (inputTokens / 1_000_000) * 0.15 + (outputTokens / 1_000_000) * 0.6;
  }
  return null;
}
