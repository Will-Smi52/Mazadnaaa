export interface CountryRule {
  code: string;
  name: string;
  regex: RegExp;
  hint: string;
  detectCarrier: (local: string) => string;
}

export const COUNTRY_RULES: CountryRule[] = [
  {
    code: "+20",
    name: "مصر (+20)",
    regex: /^(?:0)?(10|11|12|15)\d{8}$/,
    hint: "010 / 011 / 012 / 015 (11 digits)",
    detectCarrier(local: string) {
      const prefix = local.replace(/^0/, "").slice(0, 2);
      const map: Record<string, string> = {
        "10": "Vodafone EG",
        "11": "e& (Etisalat) EG",
        "12": "Orange EG",
        "15": "WE Egypt",
      };
      return map[prefix] ?? "Mobile SIM (EG)";
    },
  },
  {
    code: "+966",
    name: "السعودية (+966)",
    regex: /^(?:0)?5\d{8}$/,
    hint: "05XXXXXXXX",
    detectCarrier: () => "Mobile SIM (SA)",
  },
  {
    code: "+971",
    name: "الإمارات (+971)",
    regex: /^(?:0)?5\d{8}$/,
    hint: "05XXXXXXXX",
    detectCarrier: () => "Mobile SIM (AE)",
  },
  {
    code: "+965",
    name: "الكويت (+965)",
    regex: /^[569]\d{7}$/,
    hint: "5 / 6 / 9 (8 digits)",
    detectCarrier: () => "Mobile SIM (KW)",
  },
  {
    code: "+974",
    name: "قطر (+974)",
    regex: /^[3567]\d{7}$/,
    hint: "3 / 5 / 6 / 7 (8 digits)",
    detectCarrier: () => "Mobile SIM (QA)",
  },
  {
    code: "+962",
    name: "الأردن (+962)",
    regex: /^(?:0)?7[789]\d{7}$/,
    hint: "077 / 078 / 079",
    detectCarrier: () => "Mobile SIM (JO)",
  },
  {
    code: "+973",
    name: "البحرين (+973)",
    regex: /^3\d{7}$/,
    hint: "3XXXXXXX",
    detectCarrier: () => "Mobile SIM (BH)",
  },
  {
    code: "+968",
    name: "عُمان (+968)",
    regex: /^[79]\d{7}$/,
    hint: "7 / 9 (8 digits)",
    detectCarrier: () => "Mobile SIM (OM)",
  },
];

const DISPOSABLE_DOMAINS = new Set([
  "tempmail.com",
  "temp-mail.org",
  "temp-mail.io",
  "10minutemail.com",
  "10minutemail.net",
  "guerrillamail.com",
  "guerrillamail.info",
  "guerrillamail.net",
  "sharklasers.com",
  "mailinator.com",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
  "throwawaymail.com",
  "trashmail.com",
  "dispostable.com",
  "getnada.com",
  "nada.email",
  "mohmal.com",
  "maildrop.cc",
  "fakemail.net",
  "emailondeck.com",
  "mintemail.com",
  "burnermail.io",
  "mailnesia.com",
  "mytemp.email",
  "tempr.email",
  "dropmail.me",
  "moakt.com",
  "incognitomail.org",
  "spamgourmet.com",
  "mailcatch.com",
  "tempinbox.com",
  "fakemailgenerator.com",
  "crazymailing.com",
  "tmail.ws",
  "tmpmail.org",
  "tmpmail.net",
]);

export function validateRealEmail(rawEmail: string): string {
  const email = String(rawEmail ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error("يرجى إدخال بريد إلكتروني صحيح");
  }
  const domain = email.split("@")[1] ?? "";
  if (
    DISPOSABLE_DOMAINS.has(domain) ||
    /(^|\.)(tempmail|temp-mail|10minutemail|guerrillamail|mailinator|yopmail|mohmal|trashmail)/i.test(
      domain,
    )
  ) {
    throw new Error("يرجى استخدام بريد إلكتروني شخصي صحيح (البريد المؤقت غير مسموح)");
  }
  return email;
}

export function validateCarrierPhone(countryCode: string, rawPhone: string) {
  const rule = COUNTRY_RULES.find((r) => r.code === countryCode);
  if (!rule) throw new Error("يرجى اختيار الدولة");
  const digits = String(rawPhone ?? "").replace(/[\s\-()]/g, "");
  if (!/^\d+$/.test(digits) || !rule.regex.test(digits)) {
    throw new Error("يرجى إدخال رقم موبايل صحيح");
  }
  const normalizedLocal = digits.replace(/^0/, "");
  return {
    country_code: rule.code,
    phone: rule.code + normalizedLocal,
    carrier_type: "mobile" as const,
    carrier_name: rule.detectCarrier(normalizedLocal),
  };
}
