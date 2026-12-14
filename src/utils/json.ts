import { Logger } from "./Logger";

const logger = new Logger("jsonParseNoThrow");
export function jsonParseNoThrow<T>(doc: string): T | null {
  try {
    return JSON.parse(doc) as T;
  } catch (_e) {
    logger.error("Error parsing JSON", _e);
  }

  return null;
}
