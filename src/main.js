import { Actor, log } from "apify";
import { runGrantsGovPipeline } from "./grants-client.js";

await Actor.init();

try {
  const input = (await Actor.getInput()) || {};
  const keyword = typeof input.keyword === "string" ? input.keyword : "artificial intelligence";
  const maxResults = input.maxResults ?? 15;

  log.info("Starting US Federal Grants.gov Intelligence Scraper", {
    keyword,
    opportunityStatuses: input.opportunityStatuses ?? ["posted"],
    agencyCodes: input.agencyCodes ?? [],
    maxResults,
    includeFullDetails: input.includeFullDetails !== false,
  });

  let extractedCount = 0;

  const { totalAvailable } = await runGrantsGovPipeline({
    keyword,
    opportunityStatuses: input.opportunityStatuses ?? ["posted"],
    agencyCodes: input.agencyCodes ?? [],
    maxResults,
    includeFullDetails: input.includeFullDetails !== false,
    maxConcurrency: input.maxConcurrency ?? 4,
    onResult: async (record) => {
      extractedCount += 1;
      // Fair Pay-Per-Event billing: charge once per extracted grant record
      await Actor.pushData(record, "grant-extracted");
    },
  });

  const summary = {
    keyword,
    totalMatchingOnGrantsGov: totalAvailable,
    grantsExtracted: extractedCount,
    completedAt: new Date().toISOString(),
  };

  await Actor.setValue("SUMMARY", summary);
  log.info("Grants.gov extraction completed", summary);
} finally {
  await Actor.exit();
}
