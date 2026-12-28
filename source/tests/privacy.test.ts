import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PRICE_URLS } from "@/lib/prices";
import { contactEmail, deleteMyData } from "@/lib/privacy";

afterEach(() => vi.unstubAllGlobals());

describe("privacy", () => {
  it("deletes only what ArthaGuard saved", async () => {
    const ls: Record<string, unknown> = { "arthaguard:portfolio:v1": "x", "arthaguard:prices:v2": "x", "arthaguard:prefs:v1": "x", "arthaguard:prices:v1": "x", other: "keep" };
    Object.defineProperty(ls, "removeItem", { value: (k: string) => { delete ls[k]; } });
    const names = ["arthaguard-abc", "someone-else"];
    const caches = { keys: async () => [...names], delete: async (k: string) => names.splice(names.indexOf(k), 1).length > 0 };
    vi.stubGlobal("window", { localStorage: ls, caches });
    vi.stubGlobal("caches", caches);
    await deleteMyData();
    expect(Object.keys(ls)).toEqual(["other"]);
    expect(names).toEqual(["someone-else"]);
  });
  it("shows a contact only when a real address was typed", () => {
    const at = (content: string) => { vi.stubGlobal("document", { querySelector: () => ({ content }) }); return contactEmail(); };
    expect(at("")).toBeNull();
    expect(at("not an email")).toBeNull();
    expect(at(" hello@example.com ")).toBe("hello@example.com");
  });
  it("names every service the site contacts, and avoids claims nobody can prove", () => {
    const page = readFileSync("components/dashboard/PrivacyPage.tsx", "utf8");
    const all = page + readFileSync("components/home/Home.tsx", "utf8");
    for (const u of Object.values(PRICE_URLS).filter((x) => x.startsWith("http"))) expect(page.toLowerCase()).toContain(new URL(u).hostname.split(".").at(-2)!);
    expect(all).not.toMatch(/100%\s*(secure|safe|private)|bank[- ](level|grade)|DPDP|compliant|military/i);
  });
});
