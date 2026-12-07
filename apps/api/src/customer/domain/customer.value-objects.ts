import {
  CustomerInputLimits,
  normalizeBoundedText,
  type CustomerValidationIssue,
} from "@nexora/shared/validation";
import { CustomerStatusVO } from "./customer-status.vo";
import {
  customerRecord,
  CUSTOMER_PROFILE_FIELDS,
  CUSTOMER_PATCH_FIELDS,
  CUSTOMER_ADDRESS_FIELDS,
} from "./customer-command";
import {
  PhoneNumber as CommonPhoneNumber,
  InvalidPhoneNumberError,
} from "../../common/value-objects/phone-number";
import {
  CountryCode as CommonCountryCode,
  InvalidCountryCodeError,
} from "../../common/value-objects/country-code";
import { z } from "zod";
import {
  CustomerCreateValidationError,
  CustomerError,
  invalid,
  type CustomerFields,
  type CustomerPatch,
  type AddressFields,
  type AddressCreate,
} from "./customer";

class InvalidCustomerScalar extends CustomerError {
  constructor(readonly reason: CustomerValidationIssue["code"]) {
    super("VALIDATION_ERROR");
  }
}

function readField<T>(
  issues: CustomerValidationIssue[] | undefined,
  field: CustomerValidationIssue["field"],
  parse: () => T,
): T | undefined {
  try {
    return parse();
  } catch (error) {
    if (!issues || !(error instanceof InvalidCustomerScalar)) throw error;
    issues.push({ field, code: error.reason });
    return undefined;
  }
}

export function text(value: unknown, max: number): string {
  const normalized = normalizeBoundedText(value, max);
  if (normalized !== null) return normalized;
  if (value === undefined || (typeof value === "string" && !value.trim()))
    throw new InvalidCustomerScalar("REQUIRED");
  if (typeof value === "string") throw new InvalidCustomerScalar("TOO_LONG");
  throw new InvalidCustomerScalar("INVALID_VALUE");
}

function nullable(value: unknown, max: number): string | null {
  return value === null ? null : text(value, max);
}

function email(value: unknown): string | null {
  const normalized = nullable(value, CustomerInputLimits.EMAIL);
  if (normalized !== null && !z.email().safeParse(normalized).success)
    throw new InvalidCustomerScalar("INVALID_EMAIL");
  return normalized;
}

export function parseCustomerPhone(value: unknown): CommonPhoneNumber {
  const input = text(value, CustomerInputLimits.PHONE_RAW);
  try {
    return CommonPhoneNumber.parse(input, "VN");
  } catch (error) {
    if (error instanceof InvalidPhoneNumberError)
      throw new InvalidCustomerScalar("INVALID_PHONE");
    throw error;
  }
}

export function parseCustomerCountryCode(value: unknown): CommonCountryCode {
  const code = text(value, CustomerInputLimits.COUNTRY_CODE);
  try {
    return CommonCountryCode.parse(code);
  } catch (error) {
    if (error instanceof InvalidCountryCodeError)
      throw new InvalidCustomerScalar("INVALID_COUNTRY_CODE");
    throw error;
  }
}

/** Backward compatibility alias */
export const PhoneNumber = { create: parseCustomerPhone };
/** Backward compatibility alias */
export const CountryCode = { create: parseCustomerCountryCode };

export function normalizeProfilePatch(
  input: CustomerPatch,
  createIssues?: CustomerValidationIssue[],
): CustomerPatch {
  customerRecord(input, CUSTOMER_PATCH_FIELDS);
  const out: CustomerPatch = {};
  if (createIssues || Object.hasOwn(input, "name"))
    out.name = readField(createIssues, "name", () =>
      text(input.name, CustomerInputLimits.NAME),
    );
  if (createIssues || Object.hasOwn(input, "phone"))
    out.phone = readField(
      createIssues,
      "phone",
      () => parseCustomerPhone(input.phone).value,
    );
  if (Object.hasOwn(input, "email"))
    out.email = readField(createIssues, "email", () => email(input.email));
  if (Object.hasOwn(input, "note"))
    out.note = readField(createIssues, "note", () =>
      nullable(input.note, CustomerInputLimits.NOTE),
    );
  if (Object.hasOwn(input, "status"))
    out.status = CustomerStatusVO.from(input.status).value;
  if (!Object.keys(out).length) invalid();
  return out;
}
export function normalizeCustomerFields(input: CustomerFields): CustomerFields {
  customerRecord(input, CUSTOMER_PROFILE_FIELDS);
  if (!Object.hasOwn(input, "name") || !Object.hasOwn(input, "phone"))
    invalid();
  return normalizeProfilePatch(input) as CustomerFields;
}
export function normalizeAddressPatch(
  input: Partial<AddressFields>,
  createIssues?: CustomerValidationIssue[],
): Partial<AddressFields> {
  customerRecord(input, CUSTOMER_ADDRESS_FIELDS);
  const out: Partial<AddressFields> = {};
  if (Object.hasOwn(input, "label"))
    out.label = readField(createIssues, "address.label", () =>
      nullable(input.label, CustomerInputLimits.ADDRESS_LABEL),
    );
  if (Object.hasOwn(input, "recipientName"))
    out.recipientName = readField(createIssues, "address.recipientName", () =>
      text(input.recipientName, CustomerInputLimits.RECIPIENT_NAME),
    );
  if (Object.hasOwn(input, "recipientPhone"))
    out.recipientPhone = readField(
      createIssues,
      "address.recipientPhone",
      () => parseCustomerPhone(input.recipientPhone).value,
    );
  if (Object.hasOwn(input, "countryCode"))
    out.countryCode = readField(
      createIssues,
      "address.countryCode",
      () => parseCustomerCountryCode(input.countryCode).value,
    );
  if (createIssues || Object.hasOwn(input, "addressText"))
    out.addressText = readField(createIssues, "address.addressText", () =>
      text(input.addressText, CustomerInputLimits.ADDRESS_TEXT),
    );
  if (!Object.keys(out).length) invalid();
  return out;
}

function withAddressDefaults(
  address: Partial<AddressFields>,
  fallback?: Pick<CustomerFields, "name" | "phone">,
): AddressCreate {
  return {
    label: null,
    countryCode: "VN",
    ...(fallback && {
      recipientName: fallback.name,
      recipientPhone: fallback.phone,
    }),
    ...address,
    addressText: address.addressText!,
  };
}

export function normalizeAddressCreate(
  input: AddressCreate,
  fallback: Pick<CustomerFields, "name" | "phone">,
): AddressFields;
export function normalizeAddressCreate(
  input: AddressCreate,
  fallback?: Pick<CustomerFields, "name" | "phone">,
): AddressCreate;
export function normalizeAddressCreate(
  input: AddressCreate,
  fallback?: Pick<CustomerFields, "name" | "phone">,
): AddressCreate {
  customerRecord(input, CUSTOMER_ADDRESS_FIELDS);
  if (!Object.hasOwn(input, "addressText")) invalid();
  return withAddressDefaults(normalizeAddressPatch(input), fallback);
}

export function normalizeCustomerCreate(
  profile: CustomerFields,
  address: AddressCreate,
): CustomerFields & { address: AddressCreate } {
  customerRecord(profile, CUSTOMER_PROFILE_FIELDS);
  customerRecord(address, CUSTOMER_ADDRESS_FIELDS);
  const issues: CustomerValidationIssue[] = [];
  const fields = normalizeProfilePatch(profile, issues);
  const initialAddress = normalizeAddressPatch(address, issues);
  if (issues.length) throw new CustomerCreateValidationError(issues);
  const normalizedProfile = fields as CustomerFields;
  return {
    ...normalizedProfile,
    address: withAddressDefaults(initialAddress, normalizedProfile),
  };
}
