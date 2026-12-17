# US Federal Grants & Funding Opportunities Scraper (Grants.gov)

Search and extract live **US Federal Grants, SBIR/STTR Funding, and Agency RFPs** directly from the official **Grants.gov** REST APIs (`search2` + `fetchOpportunity`) — zero browser overhead, zero proxy burn, 100% structured JSON ready for B2B grant agencies, startups, universities, nonprofits, and AI Agents (Apify MCP Server).

## What This Actor Extracts

- **Identifiers & Links**: `opportunityId`, `opportunityNumber`, `title`, `agency`, `agencyCode`, `cfdaNumbers`, direct `grantUrl` (`https://www.grants.gov/search-results-detail/{id}`).
- **Funding & Award Ceilings**: `awardCeilingUsd`, `awardFloorUsd`, `estimatedTotalFundingUsd`, `expectedAwards`, `costSharingRequired`.
- **Deadlines & Urgency**: `status` (`posted` / `forecasted`), `openDate`, `closeDate`, and computed `daysUntilClose`.
- **Eligibility & Direct Agency Contacts**: `eligibleApplicants` (Small businesses, Nonprofits, Universities, Unrestricted, etc.), `fundingCategories`, `agencyContactEmail`, `agencyContactName`, and clean plain-text `synopsisText`.

## Fair Pay-Per-Event Pricing

Billed via **`grant-extracted`** (`$6.00 / 1,000 grants`, with Store discounts down to `$4.20 / 1,000`). Run scheduled daily alerts for keywords like `"artificial intelligence"`, `"cybersecurity"`, `"clean energy"`, `"SBIR"`, or specific federal agencies (`NSF`, `DOE`, `HHS`, `DOD`, `NASA`).
