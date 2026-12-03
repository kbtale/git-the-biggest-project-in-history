const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_REGEX_LENGTH = 128;
const SAFE_REGEX_FLAGS = /^[imu]*$/;
const NESTED_QUANTIFIER_PATTERN = /\([^)]*[+*?][^)]*\)[+*?]|\([^)]*\|[^)]*\)[+*]{2,}/;

export function isForbiddenKey(key: string): boolean {
  return FORBIDDEN_KEYS.has(key);
}

export function assertSafeKey(key: string): void {
  if (isForbiddenKey(key)) {
    throw new Error(`Rejected unsafe key: ${key}`);
  }
}

export function createSafeRecord<T>(entries?: Iterable<[string, T]>): Record<string, T> {
  const record = Object.create(null) as Record<string, T>;
  if (entries) {
    for (const [key, value] of entries) {
      assertSafeKey(key);
      record[key] = value;
    }
  }
  return record;
}

export function setSafeEntry<T>(record: Record<string, T>, key: string, value: T): void {
  assertSafeKey(key);
  record[key] = value;
}

export function normalizeVirtualPath(rawPath: string): string | null {
  if (!rawPath || rawPath.includes("\0") || rawPath.includes("\r") || rawPath.includes("\n")) {
    return null;
  }
  const normalizedSlashes = rawPath.replaceAll("\\", "/");
  if (normalizedSlashes.startsWith("/") || /^[a-zA-Z]:/.test(normalizedSlashes)) {
    return null;
  }
  const segments = normalizedSlashes.split("/");
  const stack: string[] = [];
  for (const segment of segments) {
    if (segment === "" || segment === ".") {
      continue;
    }
    if (segment === "..") {
      if (stack.length === 0) {
        return null;
      }
      stack.pop();
      continue;
    }
    if (isForbiddenKey(segment)) {
      return null;
    }
    stack.push(segment);
  }
  if (stack.length === 0) {
    return null;
  }
  return stack.join("/");
}

export function compileSafeRegex(pattern: string, flags = ""): RegExp | null {
  if (!pattern || pattern.length > MAX_REGEX_LENGTH) {
    return null;
  }
  if (!SAFE_REGEX_FLAGS.test(flags)) {
    return null;
  }
  if (NESTED_QUANTIFIER_PATTERN.test(pattern)) {
    return null;
  }
  try {
    return new RegExp(pattern, flags);
  } catch {
    return null;
  }
}
