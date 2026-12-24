import type { CartConstraints, Diet, VegType } from "@/db/schema";

export const DATA_ALLERGEN_TAGS = [
  "dairy",
  "gluten",
  "soy",
  "peanut",
  "tree_nut",
  "egg",
  "shellfish",
] as const;

export type DataAllergen = (typeof DATA_ALLERGEN_TAGS)[number];
export type KnownAllergen = DataAllergen | "fish";

export const HIGH_VALUE_THRESHOLD_RUPEES = 2000;
export const MAX_CART_ITEM_QUANTITY = 50;

export const DIET_STRICTNESS: Record<Diet, number> = {
  nonveg: 0,
  eggetarian: 1,
  veg: 2,
  jain: 3,
};

export function tightenDiet(profileDiet: Diet, sessionDiet?: Diet): Diet {
  if (!sessionDiet) return profileDiet;
  return DIET_STRICTNESS[sessionDiet] >= DIET_STRICTNESS[profileDiet]
    ? sessionDiet
    : profileDiet;
}

const ALLERGEN_SYNONYMS: Record<string, KnownAllergen[]> = {
  // dairy
  dairy: ["dairy"],
  milk: ["dairy"],
  lactose: ["dairy"],
  // gluten
  gluten: ["gluten"],
  wheat: ["gluten"],
  // soy
  soy: ["soy"],
  soya: ["soy"],
  soybean: ["soy"],
  soybeans: ["soy"],
  "soy sauce": ["soy"],
  // peanut
  peanut: ["peanut"],
  peanuts: ["peanut"],
  groundnut: ["peanut"],
  groundnuts: ["peanut"],
  // tree_nut
  tree_nut: ["tree_nut"],
  "tree nut": ["tree_nut"],
  "tree nuts": ["tree_nut"],
  treenut: ["tree_nut"],
  treenuts: ["tree_nut"],
  cashew: ["tree_nut"],
  cashews: ["tree_nut"],
  almond: ["tree_nut"],
  almonds: ["tree_nut"],
  walnut: ["tree_nut"],
  walnuts: ["tree_nut"],
  pistachio: ["tree_nut"],
  pistachios: ["tree_nut"],
  hazelnut: ["tree_nut"],
  hazelnuts: ["tree_nut"],
  // combined nuts
  nut: ["peanut", "tree_nut"],
  nuts: ["peanut", "tree_nut"],
  // egg
  egg: ["egg"],
  eggs: ["egg"],
  // shellfish
  shellfish: ["shellfish"],
  prawn: ["shellfish"],
  prawns: ["shellfish"],
  shrimp: ["shellfish"],
  shrimps: ["shellfish"],
  crab: ["shellfish"],
  crabs: ["shellfish"],
  lobster: ["shellfish"],
  // fish (NOT tagged in dataset — handled via name + cuisine block + unverifiability warning)
  fish: ["fish"],
  fishes: ["fish"],
};

export interface NormalizedAllergens {
  /** Canonical dataset tags to block (dairy, gluten, soy, peanut, tree_nut, egg, shellfish) */
  dataTags: DataAllergen[];
  /** Whether the user declared a fish allergy */
  hasFishAllergy: boolean;
  /** Any declared allergens not present in dataset tags and not fish (e.g. sesame) */
  unverifiable: string[];
}

export function normalizeAllergens(rawList: string[]): NormalizedAllergens {
  const dataSet = new Set<DataAllergen>();
  const unverifiableSet = new Set<string>();
  let hasFishAllergy = false;

  for (const raw of rawList) {
    const cleaned = raw
      .trim()
      .toLowerCase()
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ");
    if (!cleaned) continue;

    // Also try underscore form for canonical tags like "tree_nut"
    const mapped =
      ALLERGEN_SYNONYMS[cleaned] ??
      ALLERGEN_SYNONYMS[cleaned.replace(/ /g, "_")];

    if (!mapped) {
      unverifiableSet.add(cleaned);
      continue;
    }

    for (const tag of mapped) {
      if (tag === "fish") {
        hasFishAllergy = true;
      } else {
        dataSet.add(tag);
      }
    }
  }

  return {
    dataTags: Array.from(dataSet).sort(),
    hasFishAllergy,
    unverifiable: Array.from(unverifiableSet).sort(),
  };
}

export interface EffectivePolicy {
  diet: Diet;
  allergens: NormalizedAllergens;
  hardBudgetCap: number | null;
  profileBudget: number | null;
  maxEtaMinutes: number | null;
  minSpice: number | null;
  maxSpice: number | null;
  budgetWarningAccepted: boolean;
}

/**
 * Combines persistent user profile with tighten-only cart/session constraints.
 * Session constraints can ONLY make rules stricter, never looser.
 */
export function buildEffectivePolicy(
  profile: {
    diet: Diet;
    allergens: string[];
    defaultBudget: number | null;
  },
  cartConstraints?: CartConstraints | null
): EffectivePolicy {
  const mergedRawAllergens = [
    ...profile.allergens,
    ...(cartConstraints?.allergens ?? []),
  ];

  return {
    diet: tightenDiet(profile.diet, cartConstraints?.diet),
    allergens: normalizeAllergens(mergedRawAllergens),
    hardBudgetCap:
      typeof cartConstraints?.max_total === "number"
        ? Math.floor(cartConstraints.max_total)
        : null,
    profileBudget:
      typeof profile.defaultBudget === "number"
        ? Math.floor(profile.defaultBudget)
        : null,
    maxEtaMinutes:
      typeof cartConstraints?.max_eta === "number"
        ? Math.floor(cartConstraints.max_eta)
        : null,
    minSpice:
      typeof cartConstraints?.min_spice === "number"
        ? cartConstraints.min_spice
        : null,
    maxSpice:
      typeof cartConstraints?.max_spice === "number"
        ? cartConstraints.max_spice
        : null,
    budgetWarningAccepted: Boolean(cartConstraints?.budget_warning_accepted),
  };
}

/**
 * Merges incoming session constraints onto existing cart constraints,
 * strictly tightening (never loosening).
 */
export function mergeTightenConstraints(
  existing: CartConstraints | null | undefined,
  incoming: CartConstraints | null | undefined
): CartConstraints {
  const base: CartConstraints = { ...(existing ?? {}) };
  if (!incoming) return base;

  if (incoming.diet) {
    base.diet = base.diet ? tightenDiet(base.diet, incoming.diet) : incoming.diet;
  }

  if (incoming.allergens && incoming.allergens.length > 0) {
    const merged = new Set([...(base.allergens ?? []), ...incoming.allergens]);
    base.allergens = Array.from(merged);
  }

  if (typeof incoming.max_total === "number" && Number.isFinite(incoming.max_total)) {
    const cap = Math.floor(incoming.max_total);
    base.max_total =
      typeof base.max_total === "number" ? Math.min(base.max_total, cap) : cap;
  }

  if (typeof incoming.max_eta === "number" && Number.isFinite(incoming.max_eta)) {
    const eta = Math.floor(incoming.max_eta);
    base.max_eta =
      typeof base.max_eta === "number" ? Math.min(base.max_eta, eta) : eta;
  }

  if (typeof incoming.min_spice === "number" && Number.isFinite(incoming.min_spice)) {
    base.min_spice =
      typeof base.min_spice === "number"
        ? Math.max(base.min_spice, incoming.min_spice)
        : incoming.min_spice;
  }

  if (typeof incoming.max_spice === "number" && Number.isFinite(incoming.max_spice)) {
    base.max_spice =
      typeof base.max_spice === "number"
        ? Math.min(base.max_spice, incoming.max_spice)
        : incoming.max_spice;
  }

  if (incoming.budget_warning_accepted === true) {
    base.budget_warning_accepted = true;
  }

  return base;
}

export interface PolicyViolation {
  code:
    | "DIET_VIOLATION"
    | "ALLERGEN_VIOLATION"
    | "UNVERIFIABLE_ALLERGEN"
    | "FISH_ALLERGY_BLOCKED"
    | "BUDGET_EXCEEDED"
    | "HIGH_VALUE_CONFIRMATION_REQUIRED"
    | "PROFILE_BUDGET_EXCEEDED"
    | "ETA_EXCEEDED"
    | "SPICE_CONSTRAINT_VIOLATION";
  message: string;
}

export interface PolicyCheckResult {
  allowed: boolean;
  violations: PolicyViolation[];
  warnings: string[];
}

export function checkDietAllowed(
  dish: { name: string; vegType: VegType; jainFriendly: boolean },
  diet: Diet
): PolicyViolation | null {
  switch (diet) {
    case "nonveg":
      return null;
    case "eggetarian":
      if (dish.vegType === "veg" || dish.vegType === "egg") return null;
      return {
        code: "DIET_VIOLATION",
        message: `"${dish.name}" is non-vegetarian and violates your eggetarian diet.`,
      };
    case "veg":
      if (dish.vegType === "veg") return null;
      return {
        code: "DIET_VIOLATION",
        message: `"${dish.name}" is ${dish.vegType} and violates your vegetarian diet.`,
      };
    case "jain":
      if (dish.vegType === "veg" && dish.jainFriendly) return null;
      if (dish.vegType !== "veg") {
        return {
          code: "DIET_VIOLATION",
          message: `"${dish.name}" is ${dish.vegType} and violates your Jain diet.`,
        };
      }
      return {
        code: "DIET_VIOLATION",
        message: `"${dish.name}" is not Jain-friendly and violates your Jain diet.`,
      };
  }
}

export function getFishAllergyWarning(): string {
  return "Our catalogue does not have a dedicated fish allergen tag. Fish-named dishes and Seafood restaurants are blocked, but safety against hidden fish ingredients (e.g. fish sauce or cross-contact) cannot be fully verified.";
}

const FISH_NAME_REGEX = /\bfish\b/i;

export function checkDishSafety(
  dish: {
    name: string;
    vegType: VegType;
    jainFriendly: boolean;
    allergens: string[];
    spiceLevel?: number;
  },
  restaurant: { name: string; cuisine: string },
  policy: EffectivePolicy,
  options?: { enforceSpice?: boolean }
): PolicyCheckResult {
  const violations: PolicyViolation[] = [];
  const warnings: string[] = [];

  // 1. Unverifiable allergens must always block and never claim safety
  if (policy.allergens.unverifiable.length > 0) {
    violations.push({
      code: "UNVERIFIABLE_ALLERGEN",
      message: `Cannot verify safety for allergen(s): ${policy.allergens.unverifiable.join(", ")}. Our dataset does not tag these allergens, so we refuse to add or claim "${dish.name}" is safe.`,
    });
  }

  // 2. Diet check
  const dietViolation = checkDietAllowed(dish, policy.diet);
  if (dietViolation) violations.push(dietViolation);

  // 3. Tagged allergen check
  const dishAllergens = new Set(dish.allergens.map((a) => a.toLowerCase()));
  const matched = policy.allergens.dataTags.filter((tag) => dishAllergens.has(tag));
  if (matched.length > 0) {
    violations.push({
      code: "ALLERGEN_VIOLATION",
      message: `"${dish.name}" contains restricted allergen(s): ${matched.join(", ")}.`,
    });
  }

  // 4. Fish allergy special handling
  if (policy.allergens.hasFishAllergy) {
    warnings.push(getFishAllergyWarning());
    const isSeafoodCuisine = restaurant.cuisine.trim().toLowerCase() === "seafood";
    const isFishNamed = FISH_NAME_REGEX.test(dish.name);
    if (isFishNamed || isSeafoodCuisine) {
      violations.push({
        code: "FISH_ALLERGY_BLOCKED",
        message: isSeafoodCuisine
          ? `"${dish.name}" is from Seafood restaurant "${restaurant.name}". All Seafood-cuisine restaurants are blocked for fish allergies because safety cannot be fully verified.`
          : `"${dish.name}" appears to contain fish and is blocked for your fish allergy.`,
      });
    }
  }

  // 5. Optional spice constraints (used mainly in filtering; not hard-blocked unless asked)
  if (options?.enforceSpice && typeof dish.spiceLevel === "number") {
    if (policy.minSpice !== null && dish.spiceLevel < policy.minSpice) {
      violations.push({
        code: "SPICE_CONSTRAINT_VIOLATION",
        message: `"${dish.name}" has spice level ${dish.spiceLevel}, below your minimum of ${policy.minSpice}.`,
      });
    }
    if (policy.maxSpice !== null && dish.spiceLevel > policy.maxSpice) {
      violations.push({
        code: "SPICE_CONSTRAINT_VIOLATION",
        message: `"${dish.name}" has spice level ${dish.spiceLevel}, above your maximum of ${policy.maxSpice}.`,
      });
    }
  }

  return {
    allowed: violations.length === 0,
    violations,
    warnings,
  };
}

export interface BudgetCheckResult {
  allowed: boolean;
  requiresExtraConfirmation: boolean;
  exceedsProfileBudget: boolean;
  violations: PolicyViolation[];
  warnings: string[];
}

/**
 * Evaluates hard cap, profile budget, and > ₹2,000 extra confirmation threshold.
 * Note: ₹2,000 does NOT trigger extra confirmation; ₹2,001 DOES.
 */
export function checkBudgetAndValue(
  totalRupees: number,
  policy: EffectivePolicy,
  options?: { confirmHighValue?: boolean; enforceHighValueFlag?: boolean }
): BudgetCheckResult {
  const violations: PolicyViolation[] = [];
  const warnings: string[] = [];

  const requiresExtraConfirmation = totalRupees > HIGH_VALUE_THRESHOLD_RUPEES;
  const exceedsProfileBudget =
    policy.profileBudget !== null && totalRupees > policy.profileBudget;

  if (policy.hardBudgetCap !== null && totalRupees > policy.hardBudgetCap) {
    violations.push({
      code: "BUDGET_EXCEEDED",
      message: `Order total ₹${totalRupees} exceeds your stated cap of ₹${policy.hardBudgetCap}.`,
    });
  }

  if (exceedsProfileBudget) {
    warnings.push(
      `Order total ₹${totalRupees} is above your profile default budget of ₹${policy.profileBudget}. Explicit user acceptance is required.`
    );
  }

  if (requiresExtraConfirmation) {
    warnings.push(
      `Order total ₹${totalRupees} is above ₹${HIGH_VALUE_THRESHOLD_RUPEES}. A separate high-value confirmation is required before placing.`
    );
    if (options?.enforceHighValueFlag && !options.confirmHighValue) {
      violations.push({
        code: "HIGH_VALUE_CONFIRMATION_REQUIRED",
        message: `Order total ₹${totalRupees} exceeds ₹${HIGH_VALUE_THRESHOLD_RUPEES}. Pass confirm_high_value: true after obtaining a second confirmation from the user.`,
      });
    }
  }

  return {
    allowed: violations.length === 0,
    requiresExtraConfirmation,
    exceedsProfileBudget,
    violations,
    warnings,
  };
}
