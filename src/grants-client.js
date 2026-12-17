const SEARCH_URL = "https://api.grants.gov/v1/api/search2";
const DETAIL_URL = "https://api.grants.gov/v1/api/fetchOpportunity";
const UA = "ApifyUSGrantsIntel/1.0 (https://apify.com/henry.tran)";

export function parseUsdAmount(val) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s || /^none$|^n\/a$|^null$/i.test(s)) return null;
  const cleaned = s.replace(/[$,\s]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function stripHtml(html) {
  if (!html) return null;
  const text = String(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/></g, "> <")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || null;
}

/**
 * Parses Grants.gov MM/DD/YYYY dates and returns days remaining from nowMs.
 */
export function computeDaysUntilClose(closeDateStr, nowMs = Date.now()) {
  if (!closeDateStr) return null;
  const m = String(closeDateStr).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  let ts;
  if (m) {
    ts = Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2]), 23, 59, 59);
  } else {
    ts = Date.parse(closeDateStr);
  }
  if (!Number.isFinite(ts)) return null;
  return Math.ceil((ts - nowMs) / 86400000);
}

async function postJson(url, payload, { fetchImpl = fetch, timeoutMs = 15000 } = {}) {
  const res = await fetchImpl(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": UA,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Grants.gov HTTP ${res.status} for ${url}`);
  return await res.json();
}

export function normalizeGrantRecord(hit, detailData = null, nowMs = Date.now()) {
  const oppId = String(hit.id || detailData?.id || "");
  const syn = detailData?.synopsis || {};
  const forecast = detailData?.forecast || {};
  const meta = Object.keys(syn).length > 0 ? syn : forecast;

  const openDate = hit.openDate || meta.postingDate || null;
  const closeDate = hit.closeDate || meta.responseDate || meta.estApplicationResponseDate || null;

  const eligibleApplicants = Array.isArray(meta.applicantTypes)
    ? meta.applicantTypes.map((a) => a?.description).filter(Boolean)
    : [];
  const fundingCategories = Array.isArray(meta.fundingActivityCategories)
    ? meta.fundingActivityCategories.map((c) => c?.description).filter(Boolean)
    : [];
  const cfdaNumbers = Array.isArray(hit.cfdaList)
    ? hit.cfdaList.map(String)
    : Array.isArray(detailData?.cfdas)
      ? detailData.cfdas.map((c) => c?.cfdaNumber).filter(Boolean)
      : [];

  const expectedAwardsRaw = parseUsdAmount(meta.numberOfAwards);

  return {
    opportunityId: oppId,
    opportunityNumber: hit.number || detailData?.opportunityNumber || "",
    title: hit.title || detailData?.opportunityTitle || "",
    agency: hit.agency || meta.agencyName || "",
    agencyCode: hit.agencyCode || detailData?.owningAgencyCode || null,
    status: hit.oppStatus || "posted",
    docType: hit.docType || null,
    openDate,
    closeDate,
    daysUntilClose: computeDaysUntilClose(closeDate, nowMs),
    awardCeilingUsd: parseUsdAmount(meta.awardCeiling),
    awardFloorUsd: parseUsdAmount(meta.awardFloor),
    estimatedTotalFundingUsd: parseUsdAmount(meta.estimatedFunding),
    expectedAwards: expectedAwardsRaw !== null ? Math.round(expectedAwardsRaw) : null,
    costSharingRequired: typeof meta.costSharing === "boolean" ? meta.costSharing : null,
    agencyContactEmail: meta.agencyContactEmail || null,
    agencyContactName: meta.agencyContactName || null,
    eligibleApplicants,
    fundingCategories,
    cfdaNumbers,
    synopsisText: stripHtml(meta.synopsisDesc || meta.forecastDesc)?.slice(0, 4000) || null,
    grantUrl: `https://www.grants.gov/search-results-detail/${oppId}`,
    extractedAt: new Date(nowMs).toISOString(),
  };
}

export async function runGrantsGovPipeline(options = {}) {
  const {
    keyword = "artificial intelligence",
    opportunityStatuses = ["posted"],
    agencyCodes = [],
    maxResults = 15,
    includeFullDetails = true,
    maxConcurrency = 4,
    fetchImpl = fetch,
    onResult = null,
  } = options;

  const limit = Math.max(1, Math.min(500, Number(maxResults) || 15));
  const statusesStr = (Array.isArray(opportunityStatuses) && opportunityStatuses.length > 0 ? opportunityStatuses : ["posted"])
    .map((s) => String(s).trim().toLowerCase())
    .filter(Boolean)
    .join("|");
  const agenciesStr = (Array.isArray(agencyCodes) ? agencyCodes : [])
    .map((a) => String(a).trim().toUpperCase())
    .filter(Boolean)
    .join("|");

  const collectedHits = [];
  let startRecordNum = 0;
  let totalAvailable = 0;

  while (collectedHits.length < limit) {
    const pageSize = Math.min(100, limit - collectedHits.length);
    const body = {
      oppStatuses: statusesStr,
      rows: pageSize,
      startRecordNum,
    };
    if (String(keyword || "").trim()) body.keyword = String(keyword).trim();
    if (agenciesStr) body.agencies = agenciesStr;

    const searchJson = await postJson(SEARCH_URL, body, { fetchImpl });
    const data = searchJson?.data || {};
    totalAvailable = Number(data.hitCount || 0);
    const hits = Array.isArray(data.oppHits) ? data.oppHits : [];
    if (hits.length === 0) break;

    collectedHits.push(...hits);
    startRecordNum += hits.length;
    if (collectedHits.length >= totalAvailable) break;
  }

  const trimmed = collectedHits.slice(0, limit);
  const concurrency = Math.max(1, Math.min(8, Number(maxConcurrency) || 4));
  const records = [];
  let cursor = 0;

  async function worker() {
    while (cursor < trimmed.length) {
      const idx = cursor++;
      const hit = trimmed[idx];
      let detail = null;
      if (includeFullDetails && hit.id) {
        try {
          const d = await postJson(DETAIL_URL, { opportunityId: Number(hit.id) }, { fetchImpl });
          detail = d?.data || null;
        } catch {
          detail = null;
        }
      }
      const record = normalizeGrantRecord(hit, detail);
      records.push(record);
      if (typeof onResult === "function") {
        await onResult(record);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, trimmed.length) }, () => worker()));
  return { totalAvailable, records };
}
