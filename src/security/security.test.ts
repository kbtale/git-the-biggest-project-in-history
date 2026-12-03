import { describe, expect, it } from "vitest";
import {
  assertSafeKey,
  compileSafeRegex,
  createSafeRecord,
  isForbiddenKey,
  normalizeVirtualPath,
  setSafeEntry,
} from "./safe-keys";
import { safeJsonParse, safeReadStorage, safeWriteStorage } from "./safe-storage";

describe("safe-keys", () => {
  it("blocks prototype pollution keys", () => {
    expect(isForbiddenKey("__proto__")).toBe(true);
    expect(isForbiddenKey("constructor")).toBe(true);
    expect(isForbiddenKey("prototype")).toBe(true);
    expect(isForbiddenKey("main")).toBe(false);
    expect(() => assertSafeKey("__proto__")).toThrow();
    expect(() => createSafeRecord([["constructor", 1]])).toThrow();
    const record = createSafeRecord<number>();
    expect(Object.getPrototypeOf(record)).toBeNull();
    setSafeEntry(record, "feat/ethics", 42);
    expect(record["feat/ethics"]).toBe(42);
    expect(() => setSafeEntry(record, "prototype", 99)).toThrow();
  });

  it("normalizes safe virtual paths and rejects traversal", () => {
    expect(normalizeVirtualPath("./src/core/engine.ts")).toBe("src/core/engine.ts");
    expect(normalizeVirtualPath("src/a/../b.ts")).toBe("src/b.ts");
    expect(normalizeVirtualPath("src\\nested\\file.ts")).toBe("src/nested/file.ts");
    expect(normalizeVirtualPath("../etc/passwd")).toBeNull();
    expect(normalizeVirtualPath("src/../../secret")).toBeNull();
    expect(normalizeVirtualPath("/etc/passwd")).toBeNull();
    expect(normalizeVirtualPath("C:\\Windows\\system.ini")).toBeNull();
    expect(normalizeVirtualPath("src/\0evil.ts")).toBeNull();
    expect(normalizeVirtualPath("src/__proto__/file.ts")).toBeNull();
    expect(normalizeVirtualPath("")).toBeNull();
  });

  it("rejects unsafe or ReDoS-prone regex patterns", () => {
    expect(compileSafeRegex("STRIPE_KEY", "i")).toBeInstanceOf(RegExp);
    expect(compileSafeRegex("(a+)+$")).toBeNull();
    expect(compileSafeRegex("(a*)*b")).toBeNull();
    expect(compileSafeRegex("a".repeat(200))).toBeNull();
    expect(compileSafeRegex("test", "g")).toBeNull();
    expect(compileSafeRegex("[unclosed")).toBeNull();
  });
});

describe("safe-storage", () => {
  const isTheme = (value: unknown): value is "war-room" | "blueprint" =>
    value === "war-room" || value === "blueprint";

  it("strips forbidden keys when parsing JSON", () => {
    const parsed = safeJsonParse('{"theme":"blueprint","__proto__":{"polluted":true}}') as Record<
      string,
      unknown
    >;
    expect(parsed.theme).toBe("blueprint");
    expect(Object.hasOwn(parsed, "__proto__")).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("validates stored data and falls back cleanly on corruption", () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    expect(safeWriteStorage("heavig.theme", "blueprint", mockStorage)).toBe(true);
    expect(safeReadStorage("heavig.theme", isTheme, "war-room", mockStorage)).toBe("blueprint");

    store.set("heavig.theme", JSON.stringify("invalid-theme"));
    expect(safeReadStorage("heavig.theme", isTheme, "war-room", mockStorage)).toBe("war-room");

    store.set("heavig.theme", "{not-valid-json");
    expect(safeReadStorage("heavig.theme", isTheme, "war-room", mockStorage)).toBe("war-room");

    expect(safeWriteStorage("__proto__", "war-room", mockStorage)).toBe(false);
  });
});
