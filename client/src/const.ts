export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

export function buildLoginUrl(
  oauthPortalUrl: string | undefined,
  appId: string | undefined,
  redirectUri: string,
  origin: string
): string | null {
  const portalUrl = oauthPortalUrl?.trim();
  const applicationId = appId?.trim();
  if (!portalUrl || !applicationId) return null;

  try {
    const url = new URL(portalUrl, origin);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return null;
    }

    url.pathname = `${url.pathname.replace(/\/+$/, "")}/app-auth`;
    url.search = "";
    url.hash = "";
    url.searchParams.set("appId", applicationId);
    url.searchParams.set("redirectUri", redirectUri);
    url.searchParams.set("state", btoa(redirectUri));
    url.searchParams.set("type", "signIn");

    return url.toString();
  } catch {
    return null;
  }
}

// Generate login URL at runtime so redirect URI reflects the current origin.
export const getLoginUrl = (): string | null => {
  const oauthPortalUrl = import.meta.env.VITE_OAUTH_PORTAL_URL;
  const appId = import.meta.env.VITE_APP_ID;
  if (!oauthPortalUrl?.trim()) {
    console.error(
      "[Auth] Login redirect unavailable: VITE_OAUTH_PORTAL_URL is not configured."
    );
    return null;
  }
  if (!appId?.trim()) {
    console.error(
      "[Auth] Login redirect unavailable: VITE_APP_ID is not configured."
    );
    return null;
  }
  if (typeof window === "undefined") {
    console.error("[Auth] Login redirect unavailable outside the browser.");
    return null;
  }

  const redirectUri = `${window.location.origin}/api/oauth/callback`;
  const loginUrl = buildLoginUrl(
    oauthPortalUrl,
    appId,
    redirectUri,
    window.location.origin
  );
  if (!loginUrl) {
    console.error(
      "[Auth] Login redirect unavailable: VITE_OAUTH_PORTAL_URL must be an HTTP(S) URL or a valid relative path."
    );
  }
  return loginUrl;
};
