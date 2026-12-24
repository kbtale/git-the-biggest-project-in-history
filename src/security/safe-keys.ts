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

function pushSegment(stack: string[], segment: string): boolean {
  if (!segment || segment === ".") return true;
  if (segment === "..") {
    if (stack.length === 0) return false;
    stack.pop();
    return true;
  }
  if (isForbiddenKey(segment)) return false;
  stack.push(segment);
  return true;
}

const CONTROL_CHAR_RE = /[\0\r\n]/;
const WINDOWS_DRIVE_RE = /^[a-zA-Z]:/;

export function normalizeVirtualPath(rawPath: string): string | null {
  if (!rawPath || CONTROL_CHAR_RE.test(rawPath)) return null;
  const normalized = rawPath.replaceAll("\\", "/");
  if (normalized.startsWith("/") || WINDOWS_DRIVE_RE.test(normalized)) return null;
  const stack: string[] = [];
  for (const segment of normalized.split("/")) {
    if (!pushSegment(stack, segment)) return null;
  }
  return stack.length > 0 ? stack.join("/") : null;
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
