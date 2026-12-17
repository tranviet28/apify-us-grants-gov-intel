import { runGrantsGovPipeline } from "./grants-client.js";

const args = process.argv.slice(2);
const kwIdx = args.indexOf("--keyword");
const maxIdx = args.indexOf("--max");
const keyword = kwIdx >= 0 && args[kwIdx + 1] ? args[kwIdx + 1] : "artificial intelligence";
const maxResults = maxIdx >= 0 && args[maxIdx + 1] ? Number(args[maxIdx + 1]) : 5;

const { totalAvailable, records } = await runGrantsGovPipeline({ keyword, maxResults });
console.log(`Total matching on Grants.gov: ${totalAvailable} | Extracted: ${records.length}`);
for (const r of records) {
  console.log(
    `[OK] ${r.opportunityNumber} | ${r.title.slice(0, 58)} | Agency=${r.agencyCode || r.agency} | Close=${r.closeDate || "open"} (${r.daysUntilClose ?? "?"}d) | Ceiling=${r.awardCeilingUsd ?? "n/a"} | Email=${r.agencyContactEmail || "n/a"}`,
  );
}
