const NO_ALLERGIES = new Set([
  "", "none", "none reported", "none known", "nil", "no", "no allergies",
  "no known allergies", "no known drug allergies", "nka", "nkda",
]);

/** True only when the whole entry says there are none, so "Hydroquinone" still warns. */
export function hasNoKnownAllergies(allergies: string): boolean {
  return NO_ALLERGIES.has(allergies.trim().toLowerCase().replace(/\.$/, ""));
}
