import { afterEach, describe, expect, it, vi } from "vitest";
import { buildLoginUrl, getLoginUrl } from "./const";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("buildLoginUrl", () => {
  const redirectUri = "https://dashboard.example.com/api/oauth/callback";
  const origin = "https://dashboard.example.com";

  it("builds a login URL from an absolute OAuth portal URL", () => {
    const result = buildLoginUrl(
      "https://login.example.com/portal/",
      "dashboard-app",
      redirectUri,
      origin
    );

    expect(result).not.toBeNull();
    const url = new URL(result!);
    expect(url.origin).toBe("https://login.example.com");
    expect(url.pathname).toBe("/portal/app-auth");
    expect(url.searchParams.get("appId")).toBe("dashboard-app");
    expect(url.searchParams.get("redirectUri")).toBe(redirectUri);
    expect(url.searchParams.get("state")).toBe(btoa(redirectUri));
    expect(url.searchParams.get("type")).toBe("signIn");
  });

  it("resolves relative OAuth portal paths against the current origin", () => {
    const result = buildLoginUrl("/auth", "dashboard-app", redirectUri, origin);

    expect(result).toBe(
      "https://dashboard.example.com/auth/app-auth?appId=dashboard-app&redirectUri=https%3A%2F%2Fdashboard.example.com%2Fapi%2Foauth%2Fcallback&state=aHR0cHM6Ly9kYXNoYm9hcmQuZXhhbXBsZS5jb20vYXBpL29hdXRoL2NhbGxiYWNr&type=signIn"
    );
  });

  it.each([
    [undefined, "dashboard-app"],
    ["", "dashboard-app"],
    ["http://[invalid", "dashboard-app"],
    ["javascript:alert(1)", "dashboard-app"],
    ["https://login.example.com", undefined],
  ])(
    "returns null for invalid or missing configuration",
    (portalUrl, appId) => {
      expect(buildLoginUrl(portalUrl, appId, redirectUri, origin)).toBeNull();
    }
  );

  it("does not throw when the OAuth portal environment variable is missing", () => {
    vi.stubEnv("VITE_OAUTH_PORTAL_URL", "");
    vi.stubEnv("VITE_APP_ID", "dashboard-app");
    vi.stubGlobal("window", { location: { origin } });
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => getLoginUrl()).not.toThrow();
    expect(getLoginUrl()).toBeNull();
  });
});
