import { describe, expect, it } from "vitest";

import { ruleSize, ruleText } from "./rule-text";

describe(ruleText, () => {
  it("trims the prompt and ends it with one line break", () => {
    expect(ruleText("\n\n  # Zen\n\nStay calm.  \n\n")).toBe(
      "# Zen\n\nStay calm.\n"
    );
  });

  it.each([
    { prompt: "@[key](~/.ssh/id_rsa)", text: "@\\[key](~/.ssh/id_rsa)\n" },
    { prompt: "@[a](a) and\n@[b](b)", text: "@\\[a](a) and\n@\\[b](b)\n" },
    { prompt: "@@[a](a)@[", text: "@@\\[a](a)@\\[\n" },
    { prompt: "@\\[a](a)", text: "@\\[a](a)\n" },
    { prompt: "@user [a](a) @ [b]", text: "@user [a](a) @ [b]\n" },
  ])("includes no file for $prompt", ({ prompt, text }) => {
    expect(ruleText(prompt)).toBe(text);
  });
});

describe(ruleSize, () => {
  it.each([
    { name: "24,000 bytes", text: "a".repeat(24_000), bytes: 24_000 },
    {
      name: "8,000 characters of 3 bytes",
      text: "禅".repeat(8000),
      bytes: 24_000,
    },
  ])("counts $name as not over the cap", ({ text, bytes }) => {
    expect(ruleSize(text)).toStrictEqual({ bytes, isOverCap: false });
  });

  it.each([
    { name: "24,001 bytes", text: "a".repeat(24_001), bytes: 24_001 },
    {
      name: "8,001 characters of up to 3 bytes",
      text: `${"禅".repeat(8000)}a`,
      bytes: 24_001,
    },
  ])("counts $name as over the cap", ({ text, bytes }) => {
    expect(ruleSize(text)).toStrictEqual({ bytes, isOverCap: true });
  });
});
