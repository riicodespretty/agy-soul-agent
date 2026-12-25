/** The message that repeats the heartbeat text `content` to the model. */
export const heartbeatNotice = (content: string) =>
  `<system-notice>\nSoul heartbeat grounding — active soul's HEARTBEAT.md:\n\n${content.trim()}\n</system-notice>`;
