import { describe, expect, it } from "vitest";
import { validateCarrierPhone, validateRealEmail } from "./validators";

describe("user validators", () => {
  it("blocks disposable temp-mail domains", () => {
    expect(() => validateRealEmail("user@tempmail.com")).toThrow();
    expect(() => validateRealEmail("user@sub.mailinator.com")).toThrow();
    expect(validateRealEmail("Ahmed@Gmail.com")).toBe("ahmed@gmail.com");
  });

  it("validates Egyptian mobile SIM prefixes and detects carrier", () => {
    expect(validateCarrierPhone("+20", "01012345678")).toEqual({
      country_code: "+20",
      phone: "+201012345678",
      carrier_type: "mobile",
      carrier_name: "Vodafone EG",
    });
    expect(validateCarrierPhone("+20", "01598765432").carrier_name).toBe("WE Egypt");
    expect(() => validateCarrierPhone("+20", "0223456789")).toThrow();
  });
});
