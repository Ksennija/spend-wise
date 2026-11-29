import { getStartupWarnings } from "./startupChecks.js";
import { trustProxySetting } from "./trustProxy.js";

describe("getStartupWarnings", () => {
  it("warns in production when TRUST_PROXY is not set, and says what goes wrong and what to do", () => {
    const warnings = getStartupWarnings({ NODE_ENV: "production" });

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("TRUST_PROXY is not set");
    expect(warnings[0]).toContain("session cookie");
    expect(warnings[0]).toContain("for example 1");
    expect(warnings[0]).toContain("handles HTTPS itself");
  });

  it.each([[""], ["false"]])("warns in production when TRUST_PROXY is %p, which trusts no proxy", (value) => {
    expect(getStartupWarnings({ NODE_ENV: "production", TRUST_PROXY: value })).toHaveLength(1);
  });

  it.each([["1"], ["2"], ["true"], ["loopback"], ["10.0.0.0/8, 192.168.0.0/16"]])(
    "does not warn in production when TRUST_PROXY is %p",
    (value) => {
      expect(getStartupWarnings({ NODE_ENV: "production", TRUST_PROXY: value })).toEqual([]);
    },
  );

  it.each([[undefined], ["development"], ["test"], [""]])("does not warn when NODE_ENV is %p", (nodeEnv) => {
    expect(getStartupWarnings({ NODE_ENV: nodeEnv })).toEqual([]);
  });
});

describe("trustProxySetting", () => {
  it.each([[undefined], [""], ["false"]])("trusts no proxy for %p", (value) => {
    expect(trustProxySetting(value)).toBeUndefined();
  });

  it("trusts every proxy for true", () => {
    expect(trustProxySetting("true")).toBe(true);
  });

  it("trusts that many proxies for a number", () => {
    expect(trustProxySetting("1")).toBe(1);
    expect(trustProxySetting("3")).toBe(3);
  });

  it("passes a subnet list or a name on as text", () => {
    expect(trustProxySetting("loopback")).toBe("loopback");
    expect(trustProxySetting("10.0.0.0/8")).toBe("10.0.0.0/8");
  });
});

describe("getStartupWarnings, the cost of hashing passwords", () => {
  it("warns in production when BCRYPT_ROUNDS is below the default", () => {
    const warnings = getStartupWarnings({ NODE_ENV: "production", TRUST_PROXY: "1", BCRYPT_ROUNDS: "4" });

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("BCRYPT_ROUNDS is 4");
    expect(warnings[0]).toContain("Unset BCRYPT_ROUNDS in production");
  });

  it.each([[undefined], ["10"], ["12"]])("does not warn in production when BCRYPT_ROUNDS is %p", (value) => {
    expect(getStartupWarnings({ NODE_ENV: "production", TRUST_PROXY: "1", BCRYPT_ROUNDS: value })).toEqual([]);
  });

  it("does not warn outside production, where the tests set 4", () => {
    expect(getStartupWarnings({ NODE_ENV: "test", BCRYPT_ROUNDS: "4" })).toEqual([]);
  });
});
