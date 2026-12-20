import { Transform } from 'class-transformer';

/** Trims human-readable text before validation, so length rules are measured on trimmed text. */
export function Trim() {
  return Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
}

/** Trims and lower-cases an email address so uniqueness is checked on a normalized value. */
export function NormalizeEmail() {
  return Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value));
}

/**
 * Explicitly converts a query-string value such as "10" into the number 10.
 * Anything that is not plain digits (for example "1.5", "abc", "1e2", " 7") is left unchanged,
 * so the following @IsInt() validator rejects it with a 400 response.
 */
export function ToStrictInteger() {
  return Transform(({ value }) =>
    typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value,
  );
}
