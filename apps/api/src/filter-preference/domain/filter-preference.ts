export const FILTER_FEATURE = "retail";
export const FILTER_SCHEMA_VERSION = 1;
export const FILTER_NAME_MAX_LENGTH = 100;
export const FILTER_REVISION_MAX = 2147483647;

type PreferenceErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "REVISION_CONFLICT";

export class FilterPreferenceError extends Error {
  constructor(readonly code: PreferenceErrorCode) {
    super(code);
  }
}

export function invalidPreference(): never {
  throw new FilterPreferenceError("VALIDATION_ERROR");
}

export function isPreferenceText(value: string): boolean {
  return !value.includes("\0") && !/[\uD800-\uDFFF]/u.test(value);
}

export function preferenceName(input: unknown): string {
  if (typeof input !== "string" || !isPreferenceText(input))
    invalidPreference();
  const name = input.trim();
  if (!name || [...name].length > FILTER_NAME_MAX_LENGTH) invalidPreference();
  return name;
}

export function preferenceRevision(input: unknown): number {
  if (
    typeof input !== "number" ||
    !Number.isInteger(input) ||
    input < 1 ||
    input > FILTER_REVISION_MAX
  )
    invalidPreference();
  return input;
}

export function checkPreferenceRevision(
  current: number,
  expected: number,
  replace = false,
): void {
  if (current !== expected || (replace && current === FILTER_REVISION_MAX))
    throw new FilterPreferenceError("REVISION_CONFLICT");
}
