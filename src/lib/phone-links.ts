/**
 * Turn an order's phone number into one WhatsApp and one Viber link.
 *
 * The shop's numbers arrive in whatever the customer typed: 071241854,
 * +38971241854, 049500300. The country cannot be read from the number alone,
 * so the order's currency decides it — MKD is Macedonia, EUR is Kosovo,
 * ALL is Albania. Numbers that already carry a country code are left alone.
 */
export function chatLinks(phone: string | null | undefined, currency?: string | null) {
  let digits = String(phone ?? "").replace(/\D/g, "");
  if (!digits) return { wa: "", viber: "" };

  if (digits.startsWith("00")) digits = digits.slice(2);

  const hasCode = /^(389|383|355)/.test(digits);
  if (!hasCode) {
    const code = currency === "ALL" ? "355" : currency === "EUR" ? "383" : "389";
    digits = digits.startsWith("0") ? code + digits.slice(1) : code + digits;
  }

  return {
    wa: `https://wa.me/${digits}`,
    viber: `viber://chat?number=%2B${digits}`,
  };
}
