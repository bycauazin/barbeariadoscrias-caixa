/**
 * A client's WhatsApp number, kept as digits with the country code
 * ("5521999998888"), the form wa.me links take. A Brazilian number typed with
 * the DDD ("(21) 99999-8888", 10 or 11 digits) gets the 55; a longer one
 * ("+55 21 99999-8888", "+351 912 345 678") is kept as typed. Leading zeros
 * ("021…", "00351…") are dialing prefixes and go away. Without the DDD it is
 * refused: WhatsApp could not open it.
 */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if (digits.length >= 12 && digits.length <= 15) return digits;
  return null;
}
