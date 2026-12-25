import { describe, expect, it } from "vitest";
import { LruCache } from "../src/lru-cache.js";

describe("LruCache", () => {
  it("evicts the least recently used entry", () => {
    const cache = new LruCache<string, number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    expect(cache.get("a")).toBe(1);
    cache.set("c", 3);
    expect(cache.has("b")).toBe(false);
    expect([cache.get("a"), cache.get("c"), cache.size]).toEqual([1, 3, 2]);
  });

  it("replaces a value without growing, and refreshes it", () => {
    const cache = new LruCache<string, number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("a", 9);
    expect(cache.size).toBe(2);
    cache.set("c", 3);
    expect([cache.get("a"), cache.get("b")]).toEqual([9, undefined]);
  });

  it("supports deletion, clearing and zero capacity", () => {
    const cache = new LruCache<string, number>(2);
    cache.set("a", 1);
    expect([cache.delete("a"), cache.delete("a")]).toEqual([true, false]);
    cache.set("b", 1);
    cache.clear();
    expect(cache.size).toBe(0);
    const disabled = new LruCache<string, number>(0);
    disabled.set("a", 1);
    expect(disabled.size).toBe(0);
    expect(() => new LruCache(-1)).toThrow(RangeError);
    expect(() => new LruCache(1.5)).toThrow(RangeError);
  });

  it("limits the total weight instead of the number of entries", () => {
    const cache = new LruCache<string, string>(10, (value) => value.length);
    cache.set("a", "1234");
    cache.set("b", "1234");
    expect(cache.get("a")).toBe("1234");
    cache.set("c", "123");
    expect([cache.has("a"), cache.has("b"), cache.has("c")]).toEqual([true, false, true]);
    // Replacing and deleting give their weight back.
    cache.set("a", "1");
    cache.delete("c");
    cache.set("d", "123456789");
    expect([cache.has("a"), cache.has("d")]).toEqual([true, true]);
    // Something too heavy is not stored, and evicts nothing.
    cache.set("e", "12345678901");
    expect([cache.has("a"), cache.has("d"), cache.has("e")]).toEqual([true, true, false]);
    cache.clear();
    cache.set("f", "1234567890");
    expect(cache.size).toBe(1);
  });
});
