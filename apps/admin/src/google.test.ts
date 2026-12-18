import { beforeEach, describe, expect, it } from "vitest";
import { googleSignInUrl, readGoogleAnswer } from "./google";

const m = new Map<string, string>();
const storage = {
  getItem: (k: string) => m.get(k) ?? null,
  setItem: (k: string, v: string) => void m.set(k, v),
  removeItem: (k: string) => void m.delete(k),
};
const jwt = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
const start = () => new URL(googleSignInUrl("cid", "http://localhost:5181", storage)).searchParams;

beforeEach(() => m.clear());

describe("google sign-in", () => {
  it("asks Google for an ID token only", () => {
    const p = start();
    expect(p.get("client_id")).toBe("cid");
    expect(p.get("redirect_uri")).toBe("http://localhost:5181/");
    expect(p.get("response_type")).toBe("id_token");
    expect(p.get("scope")).toBe("openid email");
  });

  it("returns the token that carries our nonce, once", () => {
    const token = jwt({ nonce: start().get("nonce"), name: "高" });
    expect(readGoogleAnswer(`#id_token=${token}&authuser=0`, storage)).toBe(token);
    expect(() => readGoogleAnswer(`#id_token=${token}`, storage)).toThrow("failed");
  });

  it("refuses a token from a sign-in this tab didn't start", () => {
    expect(() => readGoogleAnswer(`#id_token=${jwt({})}`, storage)).toThrow("failed");
    start();
    expect(() => readGoogleAnswer(`#id_token=${jwt({ nonce: "other" })}`, storage)).toThrow("failed");
    start();
    expect(() => readGoogleAnswer("#id_token=garbage", storage)).toThrow("failed");
  });

  it("reports a cancelled sign-in", () => {
    start();
    expect(() => readGoogleAnswer("#error=access_denied", storage)).toThrow("cancelled");
  });

  it("ignores other fragments", () => {
    expect(readGoogleAnswer("", storage)).toBeNull();
    expect(readGoogleAnswer("#section", storage)).toBeNull();
  });
});
