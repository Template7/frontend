import { afterEach, describe, expect, it, vi } from "vitest";
import { createTokenStore } from "./tokens";

afterEach(() => vi.unstubAllGlobals());

const login = { accessToken: "a1", refreshToken: "r1", expiresIn: 600 };

/** A store, its storage, and a way to send it the event of a change made by another tab. */
function setup() {
  let onStorage: (e: object) => void = () => {};
  vi.stubGlobal("addEventListener", (_: string, fn: (e: object) => void) => void (onStorage = fn));
  const m = new Map<string, string>();
  const storage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
  const store = createTokenStore("t", storage);
  const listener = vi.fn();
  const otherTab = (key: string | null, newValue: string | null, storageArea: object = storage) => {
    const oldValue = key === null ? null : storage.getItem(key);
    if (storageArea === storage) {
      if (key === null) m.clear();
      else if (newValue === null) m.delete(key);
      else m.set(key, newValue);
    }
    onStorage({ key, oldValue, newValue, storageArea });
  };
  return { store, listener, otherTab };
}

describe("createTokenStore", () => {
  it("signs in when another tab does", () => {
    const { store, listener, otherTab } = setup();
    store.subscribe(listener);
    otherTab("t", "r1");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.refreshToken()).toBe("r1");
  });

  it.each(["t", null])("signs out when another tab does (key %s)", (key) => {
    const { store, listener, otherTab } = setup();
    store.set(login);
    store.subscribe(listener);
    otherTab(key, null);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.accessToken()).toBeNull();
    expect(store.refreshToken()).toBeNull();
  });

  it("keeps its access token when another tab refreshes, and ignores other keys and storages", () => {
    const { store, listener, otherTab } = setup();
    store.set(login);
    store.subscribe(listener);
    otherTab("t", "r2");
    otherTab("other", null);
    otherTab("t", null, {});
    expect(listener).not.toHaveBeenCalled();
    expect(store.accessToken()).toBe("a1");
    expect(store.refreshToken()).toBe("r2");
  });
});
