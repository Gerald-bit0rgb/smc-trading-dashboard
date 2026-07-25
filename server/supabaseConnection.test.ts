import { describe, it, expect } from "vitest";

describe("Supabase Connection", () => {
  it("should have SUPABASE_URL configured", () => {
    const url = process.env.SUPABASE_URL;
    expect(url).toBeDefined();
    expect(url).toContain("supabase.co");
  });

  it("should have SUPABASE_ANON_KEY configured", () => {
    const key = process.env.SUPABASE_ANON_KEY;
    expect(key).toBeDefined();
    expect(key!.length).toBeGreaterThan(50);
  });

  it("should be able to reach Supabase project (URL is valid)", async () => {
    const url = process.env.SUPABASE_URL;
    if (!url) throw new Error("SUPABASE_URL not set");

    // Call the functions endpoint with anon key — even if no function exists,
    // a valid URL+key combo returns 404 (function not found) not 5xx
    const response = await fetch(`${url}/rest/v1/`, {
      headers: {
        "apikey": process.env.SUPABASE_ANON_KEY!,
        "Authorization": `Bearer ${process.env.SUPABASE_ANON_KEY!}`,
      },
    });

    // 401 means RLS is active (expected for anon on root), not 5xx (broken URL)
    // Any response < 500 means the project is reachable
    expect(response.status).toBeLessThan(500);
  });
});
