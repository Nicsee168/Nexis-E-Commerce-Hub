# Nexis E-Commerce Hub | Dashboard v2 preview

This branch does not change the production branch. The dashboard has seven client slots and three separate first-party store slots, real/demo isolation, Malaysia date filters, CSV imports and a local JSON backup. "—" means unknown. ROAS is sum of paired GMV Max ad revenue divided by sum of paired ad spend; store GMV is never substituted. Data is not live by default. Do not commit customer reports, tokens, or customer data.

## Preview and manual import

Open index.html, select the account slot and source, then download the matching CSV header. Import daily aggregate rows only; same slot/source/date replaces the previous row. v1 data is read from the same browser/origin and preserved under additional legacy slots; it is not uploaded automatically. Use the original site or a local preview if the branch does not have a Pages preview configured.

## Private Cloudflare deployment

1. Create a test D1 database and execute schema.sql on it. Create a Pages preview from this branch (static output should contain index.html; keep the root functions/ directory as the Pages Functions source). Bind the D1 database as NEXIS_DB for the chosen environment.
2. Gate the intended hostname, including any aliases or branch URLs exposing real data, with a Cloudflare Access policy for the authorized operator only. Do not bind production data to an unprotected preview. Configure NEXIS_ACCESS_ISSUER (https://YOUR-TEAM.cloudflareaccess.com), NEXIS_ACCESS_AUD (from the Access app) and NEXIS_ALLOWED_EMAIL in Cloudflare, not in Git. The API verifies the signed JWT, audience and email; it never returns reports if not authorized. Keep preview and production data separate. Test an allowed login on two devices and confirm an unauthenticated request cannot read or write.
3. /api/nexis-dashboard stores approved aggregate CSV imports for the ten default slots. Labels and legacy imports remain local per browser. There is no auto-refresh job or platform credential in this preview. Verify exact account IDs, permissions, date, currency and totals before enabling any scheduled source.

## Live data work remaining

- TikTok Shop orders: authorized shops through TikTok Shop Partner Center, separately from advertising. Use aggregate daily totals only, reconcile canceled/refunded order treatment with Seller Center.
- TikTok Ads and GMV Max: advertiser authorization with read-only reporting scopes for each account, including the two video campaigns. First confirm the accessible advertiser/shop IDs and report fields against Ads Manager. Brand total plays, 15-second focused views and impressions are separate.
- If any account is actually Shopee, confirm its shop and approved Open Platform access before building a connector. CSV imports remain usable in the interim.
- Keep all credentials server-side. After auth, first test one account, reconcile a past full Malaysia day, then add the remaining accounts. Use dated idempotent upserts and keep credentials out of logs. Label last successful refresh separately from metric dates.

References: [Pages D1 binding](https://developers.cloudflare.com/d1/best-practices/use-d1-from-pages/), [Cloudflare Access JWT](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/), [TikTok Ads authorization](https://business-api.tiktok.com/gateway/docs/index?doc_id=1766037914914818), [TikTok Shop authorized shops](https://partner.tiktokshop.com/docv2/page/6507ead7b99d5302be949ba9).

## Source mapping and fulfillment

- For each client keep Ads Manager paid campaigns, TikTok profile/post analytics, and Shop reporting distinct. GMV Max is a separate advertising measure; do not mix it into Ads Manager standard video campaigns. AY Office spans all three account surfaces. Ayam Penyet KJ and MESO are video clients, no store totals expected.
- The three first-party stores are Shopee, TikTok Shop and Lazada. Shopee ad spend is imported separately from store orders. Fulfillment (BigSeller) is a read-only view, not an eleventh store and not a second count of sales orders. Track Malaysia-day new orders and pending-order snapshot counts per platform. Never sum backlog snapshots across dates. No customer-order identifiers, buyer details, or print actions are needed.
- Campaign-level examples and original post registration are local only. Choosing a registered original post for a draft does not authorize promotion, publish the ad, or guarantee Spark Ads eligibility. Use the approved TikTok Accounts permission for post data, Ads Marketing permission for reporting, and separate write authorization for approved campaign actions. Test those individually. See [Accounts API](https://business-api.tiktok.com/portal/docs/accounts-api-overview/v1.3).

- For Lazada, verify the exact store in BigSeller first. If using Lazada directly, establish [seller authorization](https://open.lazada.com/apps/doc/doc?docId=108260&nodeId=10777). Never assign a platform-wide pending count to a shop unless the shop is explicitly matched.

## BigSeller fulfillment timestamps

The Dispatch view stores only pending-order logistics and MYT timing fields (`order_time`, `paid_time`, `expire_time`, `logistics`), as a local per-store replacement snapshot. It sorts by expiry and distinguishes missing, past-due, and due within six hours. It never marks an order shipped or canceled, and does not print or sync. Import only anonymized values, never order IDs, buyer records, addresses, or tracking numbers. Source time labels are not interchangeable: Created = Order Time; Paid = payment; Expire = latest ship-by time. [Official BigSeller time field guide](https://help.bigseller.com/en_US/detailPage/introduction-to-the-meaning-of-time-fields-in-the-order-fulfillment-process.7922).
