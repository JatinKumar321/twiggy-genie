import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

export type SupportedProvider = "google" | "openai" | "groq" | "openrouter";

export interface LlmConfig {
  provider: SupportedProvider;
  model: string;
}

export function getLlmConfig(): LlmConfig {
  const rawProvider = (process.env.LLM_PROVIDER ?? "google").toLowerCase().trim();
  const provider: SupportedProvider =
    rawProvider === "openai" || rawProvider === "groq" || rawProvider === "openrouter"
      ? rawProvider
      : "google";

  const defaultModels: Record<SupportedProvider, string> = {
    google: "gemini-3.8-flash",
    openai: "gpt-4o-mini",
    groq: "llama-3.3-70b-versatile",
    openrouter: "google/gemini-3.8-flash",
  };

  const model = process.env.LLM_MODEL?.trim() || defaultModels[provider];
  return { provider, model };
}

export function getLanguageModel(override?: Partial<LlmConfig>): LanguageModel {
  const base = getLlmConfig();
  const provider = override?.provider ?? base.provider;
  const model = override?.model ?? base.model;

  switch (provider) {
    case "google": {
      const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
      if (!apiKey) {
        throw new Error(
          "GOOGLE_GENERATIVE_AI_API_KEY is missing. Add it to .env (or Vercel environment variables)."
        );
      }
      const google = createGoogleGenerativeAI({ apiKey });
      return google(model);
    }
    case "openai": {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        throw new Error("OPENAI_API_KEY is missing.");
      }
      const openai = createOpenAI({ apiKey });
      return openai(model);
    }
    case "groq": {
      const apiKey = process.env.GROQ_API_KEY;
      if (!apiKey) {
        throw new Error("GROQ_API_KEY is missing.");
      }
      const groq = createOpenAI({
        apiKey,
        baseURL: "https://api.groq.com/openai/v1",
      });
      return groq(model);
    }
    case "openrouter": {
      const apiKey = process.env.OPENROUTER_API_KEY;
      if (!apiKey) {
        throw new Error("OPENROUTER_API_KEY is missing.");
      }
      const openrouter = createOpenAI({
        apiKey,
        baseURL: "https://openrouter.ai/api/v1",
      });
      return openrouter(model);
    }
  }
}

/**
 * Estimates USD cost for Gemini 3.8 Flash based on official pricing:
 * - Through 2026-12-31 (introductory): $0.75 / 1M input, $3.75 / 1M output
 * - From 2027-01-01 (standard):         $1.50 / 1M input, $7.50 / 1M output
 * Returns null for unrecognized models so we never fabricate costs.
 */
export function estimateLlmCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
  atDate: Date = new Date()
): number | null {
  const m = model.toLowerCase();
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
