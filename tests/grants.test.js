import assert from "node:assert/strict";
import test from "node:test";
import { computeDaysUntilClose, normalizeGrantRecord, parseUsdAmount, runGrantsGovPipeline, stripHtml } from "../src/grants-client.js";

test("parseUsdAmount, stripHtml, and computeDaysUntilClose handle Grants.gov quirks", () => {
  assert.equal(parseUsdAmount("none"), null);
  assert.equal(parseUsdAmount("$1,250,000"), 1250000);
  assert.equal(parseUsdAmount("550"), 550);
  assert.equal(stripHtml("<p>Hello &amp; <b>world</b></p>"), "Hello & world");

  const fixedNow = Date.UTC(2026, 11, 17, 0, 0, 0);
  assert.equal(computeDaysUntilClose("12/27/2026", fixedNow), 11);
  assert.equal(computeDaysUntilClose("", fixedNow), null);
});

test("normalizeGrantRecord merges search hit and fetchOpportunity synopsis cleanly", () => {
  const fixedNow = Date.UTC(2026, 11, 17, 0, 0, 0);
  const rec = normalizeGrantRecord(
    {
      id: "355001",
      number: "NSF-26-501",
      title: "AI Safety Research Grant",
      agency: "National Science Foundation",
      agencyCode: "NSF",
      oppStatus: "posted",
      openDate: "12/01/2026",
      closeDate: "01/16/2027",
      cfdaList: ["47.070"],
    },
    {
      synopsis: {
        awardCeiling: "2000000",
        awardFloor: "250000",
        estimatedFunding: "15000000",
        numberOfAwards: "10",
        costSharing: false,
        agencyContactEmail: "grants@nsf.gov",
        applicantTypes: [{ description: "Small businesses" }, { description: "Universities" }],
        fundingActivityCategories: [{ description: "Science and Technology" }],
        synopsisDesc: "<p>Funding for verifiable AI.</p>",
      },
    },
    fixedNow,
  );

  assert.equal(rec.opportunityId, "355001");
  assert.equal(rec.awardCeilingUsd, 2000000);
  assert.equal(rec.estimatedTotalFundingUsd, 15000000);
  assert.equal(rec.expectedAwards, 10);
  assert.equal(rec.agencyContactEmail, "grants@nsf.gov");
  assert.deepEqual(rec.eligibleApplicants, ["Small businesses", "Universities"]);
  assert.equal(rec.synopsisText, "Funding for verifiable AI.");
  assert.equal(rec.grantUrl, "https://www.grants.gov/search-results-detail/355001");
});

test("runGrantsGovPipeline paginates search2 and enriches records via fetchOpportunity", async () => {
  const mockFetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    if (String(url).includes("search2")) {
      return new Response(
        JSON.stringify({
          data: {
            hitCount: 2,
            oppHits: [
              { id: "101", number: "DOE-AI-1", title: "Grid AI", agency: "DOE", agencyCode: "DOE", oppStatus: "posted", closeDate: "03/01/2027" },
              { id: "102", number: "NIH-AI-2", title: "Med AI", agency: "HHS", agencyCode: "HHS", oppStatus: "posted", closeDate: "04/01/2027" },
            ],
          },
        }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        data: {
          id: body.opportunityId,
          synopsis: {
            awardCeiling: "500000",
            agencyContactEmail: `contact${body.opportunityId}@agency.gov`,
            synopsisDesc: "<p>Detailed synopsis</p>",
          },
        },
      }),
      { status: 200 },
    );
  };

  const out = await runGrantsGovPipeline({ keyword: "AI", maxResults: 5, fetchImpl: mockFetch });
  assert.equal(out.totalAvailable, 2);
  assert.equal(out.records.length, 2);
  assert.equal(out.records[0].awardCeilingUsd, 500000);
  assert.ok(out.records.some((r) => r.agencyContactEmail === "contact102@agency.gov"));
});
