/** Removes the control characters that a terminal obeys. Tabs and line breaks stay. */
export const printableText = (text: string) =>
  text.replaceAll(/(?![\n\t])\p{Cc}/gu, "");
