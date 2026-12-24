import { z } from "zod";

export const DietSchema = z.enum(["veg", "jain", "eggetarian", "nonveg"]);

export const VALID_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Pune",
  "Chennai",
] as const;

export const SignupSchema = z.object({
  email: z.string().trim().email().max(255).transform((v) => v.toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  name: z.string().trim().min(1).max(80).optional(),
  city: z.string().trim().min(1).max(64).default("Bengaluru"),
  address_text: z.string().trim().min(1).max(300).optional(),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  diet: DietSchema.default("nonveg"),
  allergens: z.array(z.string().trim().min(1).max(64)).max(20).default([]),
  default_budget: z.number().int().positive().max(100000).nullable().optional(),
});

export const LoginSchema = z.object({
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  password: z.string().min(1),
});

export const UpdateProfileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  address_text: z.string().trim().min(1).max(300).optional(),
  city: z.string().trim().min(1).max(64).optional(),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  diet: DietSchema.optional(),
  allergens: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
  default_budget: z.number().int().positive().max(100000).nullable().optional(),
});

export const EvalTokenRequestSchema = z.object({
  diet: DietSchema,
  allergens: z.array(z.string().trim().min(1).max(64)).max(20).default([]),
  city: z.string().trim().min(1).max(64),
  budget: z.number().int().positive().max(100000).optional(),
});

export const CreateTokenSchema = z.object({
  label: z.string().trim().min(1).max(80).default("MCP Token"),
});
