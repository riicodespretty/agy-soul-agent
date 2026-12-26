/** Antigravity cuts a rule file after this many bytes. */
export const RULE_CAP_BYTES = 24_000;

/** The text of the rule file for `prompt`. It has no `@[`, which would include another file. */
export const ruleText = (prompt: string) =>
  `${prompt.trim().replaceAll("@[", "@\\[")}\n`;

/** The size of `text` in UTF-8, and whether Antigravity would cut it. */
export const ruleSize = (text: string) => {
  const bytes = Buffer.byteLength(text);

  return { bytes, isOverCap: bytes > RULE_CAP_BYTES };
};
