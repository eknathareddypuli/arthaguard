import { describe, expect, it } from "vitest";
import { holdingsFromCsv, holdingsToCsv, parseCsv } from "@/lib/csv";
import { createSamplePortfolio } from "@/lib/samplePortfolio";

const TODAY = "2026-12-27";
let n = 0;
const read = (t: string) => holdingsFromCsv(t, TODAY, () => `id${n++}`);

describe("csv", () => {
  it("reads quotes, commas, CRLF and a BOM", () =>
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""",2\r\n')).toEqual([["a", "b"], ['x, "y"', "2"]]));
  it("round-trips the sample portfolio", () => {
    const { holdings } = createSamplePortfolio(TODAY);
    const back = read(holdingsToCsv(holdings, TODAY));
    expect(back.errors).toEqual([]);
    expect(back.holdings.map((h) => ({ ...h, id: "" }))).toEqual(holdings.map((h) => ({ ...h, id: "" })));
  });
  it("reports bad rows by line and keeps good ones", () => {
    const r = read("bucket,name,type,amount,current_value,holding_months\nfund,My Fund,Debt,\"1,00,000\",110000,6\nstock,X,,1,,\nfund,ABCDE1234F fund,Debt,1000,1000,2\nfund,Acct 1234 5678 9012,Debt,1000,1000,2");
    expect(r.holdings).toHaveLength(1);
    expect(r.holdings[0]).toMatchObject({ invested: 100_000, purchaseDate: "2026-06-27" });
    expect(r.errors.map((e) => e.line)).toEqual([3, 4, 5]);
    expect(r.errors[1].message).toMatch(/PAN/);
  });
  it("defuses spreadsheet formulas on export", () => {
    const [h] = createSamplePortfolio(TODAY).holdings;
    expect(holdingsToCsv([{ ...h, bankName: "=1+1" } as typeof h], TODAY)).toContain("'=1+1");
  });
});
