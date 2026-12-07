export const CUSTOMER_VALIDATION_FIELDS = [
  "name",
  "phone",
  "email",
  "note",
  "address.label",
  "address.recipientName",
  "address.recipientPhone",
  "address.countryCode",
  "address.addressText",
] as const;

export const CUSTOMER_VALIDATION_CODES = [
  "REQUIRED",
  "TOO_LONG",
  "INVALID_VALUE",
  "INVALID_EMAIL",
  "INVALID_PHONE",
  "INVALID_COUNTRY_CODE",
] as const;

export interface CustomerValidationIssue {
  field: (typeof CUSTOMER_VALIDATION_FIELDS)[number];
  code: (typeof CUSTOMER_VALIDATION_CODES)[number];
}

export function readCustomerValidationIssues(
  value: unknown,
): CustomerValidationIssue[] | undefined {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > CUSTOMER_VALIDATION_FIELDS.length
  )
    return undefined;

  const issues: CustomerValidationIssue[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Object.keys(item).length !== 2)
      return undefined;
    const field = CUSTOMER_VALIDATION_FIELDS.find((key) => key === item.field);
    const code = CUSTOMER_VALIDATION_CODES.find((key) => key === item.code);
    if (!field || !code || issues.some((issue) => issue.field === field))
      return undefined;
    if (
      (code === "INVALID_EMAIL" && field !== "email") ||
      (code === "INVALID_COUNTRY_CODE" && field !== "address.countryCode") ||
      (code === "INVALID_PHONE" &&
        field !== "phone" &&
        field !== "address.recipientPhone")
    )
      return undefined;
    issues.push({ field, code });
  }
  return issues;
}
