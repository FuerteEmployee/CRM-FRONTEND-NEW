// Shared form rules for login accounts (company owners, admins, Setup staff,
// HRMS staff). The backend enforces the same rules in
// CRM-BACKEND/src/utils/accountUniqueness.js — one email / one mobile per
// account across the whole software, mobile exactly 10 digits.

export const PHONE_10_MESSAGE = "Mobile number must be exactly 10 digits";
export const PHONE_REQUIRED_MESSAGE = "Mobile number is required (10 digits)";

/** Keep only digits, at most 10 — use in a mobile input's onChange. */
export const clampPhone10 = (value: string) => String(value || "").replace(/\D/g, "").slice(0, 10);

/** True when the value is exactly 10 digits. */
export const isValidPhone10 = (value: unknown) => /^\d{10}$/.test(String(value ?? "").trim());

/**
 * Error text for a mobile field, or "" when fine.
 * `required` — creating an account, or editing a form that shows the field.
 */
export const phone10Error = (value: unknown, required = true) => {
  const v = String(value ?? "").trim();
  if (!v) return required ? PHONE_REQUIRED_MESSAGE : "";
  return isValidPhone10(v) ? "" : PHONE_10_MESSAGE;
};

// Email: the app shows its own message under the field (forms use noValidate,
// so Chrome's popup never covers links like "Forgot password?").
export const EMAIL_REQUIRED_MESSAGE = "Email is required";
export const EMAIL_INVALID_MESSAGE = "Please enter a valid email address";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** True when the value looks like name@domain.tld. */
export const isValidEmail = (value: unknown) => EMAIL_RE.test(String(value ?? "").trim());

/** Error text for an email field, or "" when fine. */
export const emailError = (value: unknown, required = true) => {
  const v = String(value ?? "").trim();
  if (!v) return required ? EMAIL_REQUIRED_MESSAGE : "";
  return isValidEmail(v) ? "" : EMAIL_INVALID_MESSAGE;
};
