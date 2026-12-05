import { describe, expect, it } from "vitest";
import { computeMinIncrement, escHtml, formatMoney, normalizeImageUrl } from "./utils";

describe("utils", () => {
  it("normalizes Google Drive share URLs to direct thumbnail URLs", () => {
    expect(
      normalizeImageUrl("https://drive.google.com/file/d/abc123_XYZ/view?usp=sharing"),
    ).toBe("https://drive.google.com/thumbnail?id=abc123_XYZ&sz=w1200");
    expect(normalizeImageUrl("https://drive.google.com/open?id=file99")).toBe(
      "https://drive.google.com/thumbnail?id=file99&sz=w1200",
    );
  });

  it("escapes HTML special characters safely", () => {
    expect(escHtml('<script>alert("xss")</script>')).toBe(
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;",
    );
  });

  it("computes tiered minimum bid increments", () => {
    expect(computeMinIncrement(300, 10)).toBe(25);
    expect(computeMinIncrement(1500, 50)).toBe(50);
    expect(computeMinIncrement(8000, 50)).toBe(100);
    expect(computeMinIncrement(30000, 50)).toBe(250);
    expect(computeMinIncrement(100000, 50)).toBe(1000);
    expect(computeMinIncrement(500000, 50)).toBe(5000);
  });

  it("formats currency in Arabic and English", () => {
    expect(formatMoney(1500, "en")).toContain("EGP");
    expect(formatMoney(1500, "ar")).toContain("ج.م");
  });
});
