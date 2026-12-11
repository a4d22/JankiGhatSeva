// Validation for the optional booking email and the contact enquiry form. Shared by client and server.
import { isEnquiryCategory, type EnquiryCategory } from "./catalog";
import { isValidIndianMobile, normalizeIndianMobile, MAX_NAME_LENGTH, type ValidationResult } from "./validation";

export const MAX_EMAIL_LENGTH = 120;
export const MAX_ENQUIRY_MESSAGE = 1000;

/** Email is optional. Returns null when nothing (or an empty string) was given. */
export function parseOptionalEmail(input: unknown): ValidationResult<string | null> {
  if (input === undefined || input === null || input === "") return { ok: true, value: null };
  if (typeof input !== "string") return { ok: false, code: "EMAIL_INVALID" };
  const value = input.trim().toLowerCase();
  if (value.length > MAX_EMAIL_LENGTH || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return { ok: false, code: "EMAIL_INVALID" };
  }
  return { ok: true, value };
}

export interface EnquiryDraft {
  category: EnquiryCategory;
  name: string;
  phone: string;
  message: string;
}

export function validateEnquiry(input: unknown): ValidationResult<EnquiryDraft> {
  if (!input || typeof input !== "object") return { ok: false, code: "INVALID_BODY" };
  const body = input as Record<string, unknown>;

  if (!isEnquiryCategory(body.category)) return { ok: false, code: "INVALID_BODY" };

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 2 || name.length > MAX_NAME_LENGTH) return { ok: false, code: "NAME_REQUIRED" };

  const phone = normalizeIndianMobile(typeof body.phone === "string" ? body.phone : "");
  if (!isValidIndianMobile(phone)) return { ok: false, code: "PHONE_INVALID" };

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (message.length < 5 || message.length > MAX_ENQUIRY_MESSAGE) return { ok: false, code: "MESSAGE_REQUIRED" };

  return { ok: true, value: { category: body.category, name, phone, message } };
}
