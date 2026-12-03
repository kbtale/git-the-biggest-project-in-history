import { isForbiddenKey } from "./safe-keys";

function sanitizeJsonValue(key: string, value: unknown): unknown {
  if (isForbiddenKey(key)) {
    return undefined;
  }
  return value;
}

export function safeJsonParse(raw: string): unknown {
  return JSON.parse(raw, sanitizeJsonValue);
}

export function safeReadStorage<T>(
  key: string,
  validate: (value: unknown) => value is T,
  fallback: T,
  storage: Pick<Storage, "getItem"> | null = typeof globalThis.localStorage !== "undefined"
    ? globalThis.localStorage
    : null,
): T {
  if (!storage || isForbiddenKey(key)) {
    return fallback;
  }
  try {
    const raw = storage.getItem(key);
    if (raw === null) {
      return fallback;
    }
    const parsed = safeJsonParse(raw);
    return validate(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function safeWriteStorage(
  key: string,
  value: unknown,
  storage: Pick<Storage, "setItem"> | null = typeof globalThis.localStorage !== "undefined"
    ? globalThis.localStorage
    : null,
): boolean {
  if (!storage || isForbiddenKey(key)) {
    return false;
  }
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
