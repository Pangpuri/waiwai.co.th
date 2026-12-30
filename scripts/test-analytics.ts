import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  analyticsPeriodBounds,
  chartBucketsOf,
  chartTickIndexes,
  isAnalyticsExcludedPath,
  isAnalyticsPeriod,
  isTrackableMarketplaceId,
  isTrackablePageViewPath,
  parseClickEvent,
  sumClicks,
} from "@/lib/analytics/model";
import { SITE } from "@/lib/site";

test("analytics: validates supported events, source/event pairs, and target identifiers", () => {
  assert.deepEqual(parseClickEvent({ type: "store_click", targetId: "shopee-serda", source: "home" }), {
    type: "store_click",
    targetId: "shopee-serda",
    source: "home",
  });
  assert.deepEqual(parseClickEvent({ type: "career_apply", targetId: "job-22", source: "careers" }), {
    type: "career_apply",
    targetId: "job-22",
    source: "careers",
  });
  assert.deepEqual(parseClickEvent({ type: "site_view", targetId: "site", source: "site" }), {
    type: "site_view",
    targetId: "site",
    source: "site",
  });

  assert.equal(parseClickEvent({ type: "site_view", targetId: "/en/news/123", source: "site" }), null);
  assert.equal(parseClickEvent({ type: "site_view", targetId: "site", source: "news" }), null);
  assert.equal(parseClickEvent({ type: "store_click", targetId: "not-a-store", source: "home" }), null);
  assert.equal(parseClickEvent({ type: "store_click", targetId: "shopee", source: "news" }), null);
  assert.equal(parseClickEvent({ type: "careers_view", targetId: "job-22", source: "careers" }), null);
  assert.equal(parseClickEvent({ type: "news_click", targetId: "bad id", source: "news" }), null);
  assert.equal(parseClickEvent({ type: "news_click", targetId: "news-1", source: "news", email: "private@example.com" }), null);
});

test("analytics: database allowlist covers every configured marketplace", () => {
  const migration = [
    "0054-click-metrics.sql",
    "0055-site-page-views.sql",
  ].map((file) => readFileSync(join(import.meta.dirname, "..", "db", "migrations", file), "utf8")).join("\n");
  for (const marketplace of SITE.marketplaces) {
    assert.ok(migration.includes(`'${marketplace.id}'`), `database allowlist is missing ${marketplace.id}`);
  }
  assert.match(migration, /p_event_type = 'site_view'/);
});

test("analytics: page views include direct public routes but exclude preview routes", () => {
  assert.equal(isTrackablePageViewPath("/th", "th"), true);
  assert.equal(isTrackablePageViewPath("/en/news/123", "en"), true);
  assert.equal(isTrackablePageViewPath("/th/preview/home", "th"), false);
  assert.equal(isTrackablePageViewPath("/admin/analytics", "th"), false);
  assert.equal(isTrackablePageViewPath("/de/about", "th"), false);
});

test("analytics: periods use Bangkok dates and weeks start on Monday", () => {
  const mondayAtBangkok = new Date("2026-01-04T18:00:00.000Z");
  assert.deepEqual(analyticsPeriodBounds("week", mondayAtBangkok), {
    from: "2026-01-05",
    through: "2026-01-05",
  });
  assert.deepEqual(analyticsPeriodBounds("month", mondayAtBangkok), {
    from: "2026-01-01",
    through: "2026-01-05",
  });
  assert.deepEqual(analyticsPeriodBounds("year", mondayAtBangkok), {
    from: "2026-01-01",
    through: "2026-01-05",
  });
  assert.deepEqual(analyticsPeriodBounds("week", new Date("2026-03-01T00:00:00.000Z")), {
    from: "2026-02-23",
    through: "2026-03-01",
  });
});

test("analytics: rejects invalid periods and groups yearly chart points by month", () => {
  assert.equal(isAnalyticsPeriod("month"), true);
  assert.equal(isAnalyticsPeriod("quarter"), false);
  assert.equal(isAnalyticsPeriod(null), false);

  const daily = [
    { day: "2026-01-01", clicks: 3, pageViews: 10 },
    { day: "2026-01-31", clicks: 2, pageViews: 5 },
    { day: "2026-02-01", clicks: 4, pageViews: 8 },
  ];
  assert.deepEqual(chartBucketsOf(daily, "year"), [
    { day: "2026-01", clicks: 5, pageViews: 15 },
    { day: "2026-02", clicks: 4, pageViews: 8 },
  ]);
  assert.deepEqual(chartBucketsOf(daily, "month"), daily);
  assert.equal(sumClicks(chartBucketsOf(daily, "year")), 9);
  assert.equal(sumClicks([]), 0);
});

/*
  ★ บัคจริงจากเจ้าของ (รอบ 423): คลิกร้านค้าใน #where-to-buy แล้วไม่มีสถิติขึ้นใน /admin
  ต้นเหตุ 2 ชั้น:
  1) หน้าแรก live ใช้บล็อก marketplaceLinks → block-renderer ใช้ <a> ธรรมดา ไม่มี TrackedLink
  2) ทาง fallback (EAV) ส่ง targetId เป็นชื่อที่แสดง ("Waiwai"/"Serda") → parseClickEvent ปฏิเสธ
*/
test("analytics: store_click ต่อสายครบทั้งบล็อก live + fallback และใช้ id ช่องทางกลาง", () => {
  assert.equal(isTrackableMarketplaceId("shopee"), true);
  assert.equal(isTrackableMarketplaceId("shopee-serda"), true);
  assert.equal(isTrackableMarketplaceId("Waiwai"), false, "ชื่อที่แสดงไม่ใช่ id กลาง");
  assert.equal(isTrackableMarketplaceId("shop-1"), false, "ช่องทางที่เพิ่มเองนอก allowlist");

  /* guard ต้องครอบพรีวิวใต้ภาษา (เดิม /th/preview/home หลุด) */
  for (const path of ["/admin", "/admin/hero", "/preview/home", "/th/preview/home", "/en/preview/t/abc"]) {
    assert.equal(isAnalyticsExcludedPath(path), true, `${path} ต้องไม่ส่งสถิติ`);
  }
  for (const path of ["/th", "/en", "/th/products", "/en/news/1"]) {
    assert.equal(isAnalyticsExcludedPath(path), false, `${path} ต้องส่งสถิติได้`);
  }

  /* live block: ปุ่มร้านในการ์ด marketplaceLinks ต้องเป็น TrackedLink + event store_click */
  const renderer = readFileSync(join(import.meta.dirname, "..", "features", "blocks", "block-renderer.tsx"), "utf8");
  assert.ok(renderer.includes("<TrackedLink"), "บล็อก marketplaceLinks ต้องใช้ TrackedLink");
  assert.ok(renderer.includes("isTrackableMarketplaceId(item.id)"), "ต้องเช็ค allowlist ก่อนส่ง event");
  assert.ok(renderer.includes('type: "store_click"') && renderer.includes('source: "home"'));
  assert.ok(renderer.includes("ariaLabel={"), "ต้องยังส่ง aria-label ให้ปุ่มร้าน");

  /* fallback EAV: ใช้ analyticsId กลาง ไม่ใช่ marketplace.id (ชื่อที่แสดง) */
  const whereToBuy = readFileSync(join(import.meta.dirname, "..", "features", "home", "ui", "where-to-buy.tsx"), "utf8");
  assert.ok(whereToBuy.includes("marketplace.analyticsId"), "fallback ต้องส่ง analyticsId");
  assert.ok(!whereToBuy.includes("targetId: marketplace.id"), "ห้ามส่งชื่อ/id ที่แสดงเป็น targetId");

  /* TrackedLink ต้องรองรับ event = null + ลิงก์ภายนอกใช้ <a> ตรง ๆ */
  const tracked = readFileSync(join(import.meta.dirname, "..", "features", "analytics", "ui", "tracked-link.tsx"), "utf8");
  assert.ok(tracked.includes("ClickEvent | null"));
  assert.ok(tracked.includes("trackClick(event)"));
  assert.ok(tracked.includes("<a"));
  const tracking = readFileSync(join(import.meta.dirname, "..", "lib", "analytics", "tracking.ts"), "utf8");
  assert.ok(tracking.includes("isAnalyticsExcludedPath(window.location.pathname)"));
});

/*
  ★ เจ้าของแจ้ง (รอบ 424): กราฟช่วง "เดือนนี้" ป้าย 30 วันซ้อนกันบนจอคอม และมุมมองมือถือล้นจอ/อ่านไม่รู้เรื่อง
  แก้ด้วย: ป้ายแกน X แบบเว้นระยะ (chartTickIndexes) + แท่งยืดหยุ่นไม่ล้น + ตารางแยกเป็นการ์ดบนมือถือ
*/
test("analytics: chart tick indexes stay readable for 30–31 day months", () => {
  assert.deepEqual(chartTickIndexes(0), []);
  assert.deepEqual(chartTickIndexes(1), [0]);
  assert.deepEqual(chartTickIndexes(-3), []);
  assert.deepEqual(chartTickIndexes(7), [0, 1, 2, 3, 4, 5, 6], "สัปดาห์ต้องมีป้ายครบทุกวัน");
  assert.deepEqual(chartTickIndexes(12, 12), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], "รายปี 12 เดือนแสดงครบเมื่อขอครบ");

  for (const count of [29, 30, 31]) {
    const indexes = chartTickIndexes(count);
    assert.ok(indexes.length >= 4 && indexes.length <= 8, `${count} วันต้องเหลือป้ายพออ่านได้`);
    assert.equal(indexes[0], 0, "ต้องมีป้ายวันแรก");
    assert.equal(indexes[indexes.length - 1], count - 1, "ต้องมีป้ายวันสุดท้าย");
    assert.deepEqual([...new Set(indexes)], indexes, "ห้ามมีดัชนีซ้ำ");
    for (let i = 1; i < indexes.length; i += 1) {
      const current = indexes[i] ?? -1;
      const previous = indexes[i - 1] ?? -2;
      assert.ok(current >= 0 && current < count);
      assert.ok(current - previous >= 2, "ป้ายต้องเว้นระยะ ไม่ชิดจนซ้อน");
    }
  }

  assert.deepEqual(chartTickIndexes(31, 1), [30], "maxTicks = 1 เหลือแท่งสุดท้าย");
  assert.deepEqual(chartTickIndexes(5, Number.NaN), [4], "maxTicks ไม่ถูกต้องถอยไปเหลือแท่งสุดท้าย");

  const dashboard = readFileSync(join(import.meta.dirname, "..", "features", "admin", "ui", "analytics-dashboard.tsx"), "utf8");
  assert.ok(dashboard.includes("chartTickIndexes"), "กราฟต้องใช้ตัวเลือก tick แบบเว้นระยะ");
  assert.ok(!dashboard.includes("min-w-4 flex-1"), "ห้ามใช้ min-w-4 กับทุกแท่ง (ทำให้แท่งดันจอจนล้น/ป้ายซ้อน)");
  assert.ok(dashboard.includes("min-w-0"), "กล่องกราฟ/การ์ดต้องมี min-w-0 กัน flex ดันล้นจอ");
  assert.ok(dashboard.includes("sm:hidden") && dashboard.includes("hidden min-w-0 overflow-x-auto sm:block"), "ตารางต้องมีการ์ดบนมือถือและตารางบนจอใหญ่");
  assert.ok(dashboard.includes("sr-only") && dashboard.includes("title={pointText}"), "แท่งทุกแท่งต้องอ่านค่าเต็มได้ผ่าน screen reader/tooltip");
  assert.ok(dashboard.includes("chartTotal") && dashboard.includes("chartPeak"), "กราฟต้องมีสรุปรวม/ค่าสูงสุดให้อ่านง่าย โดยเฉพาะช่วง 30 วัน");

  /* รอบ 444: คอลัมน์ "จำนวน" ต้องกว้างพอและไม่ตัดคำ (เดิมคำว่า "จำนวน" ขึ้นบรรทัดใหม่จนอ่านไม่ครบ) */
  const clicksHeader = dashboard.match(/<th[^>]*>\s*\{strings\.columnClicks\}\s*<\/th>/)?.[0] ?? "";
  assert.ok(clicksHeader.includes("whitespace-nowrap"), "หัวคอลัมน์ 'จำนวน' ต้องไม่ตัดคำขึ้นบรรทัดใหม่");
  assert.ok(clicksHeader.includes("w-28") && clicksHeader.includes("min-w-[7rem]"), "คอลัมน์ 'จำนวน' ต้องมีความกว้างขั้นต่ำพอสมควร");
  assert.ok(dashboard.includes("pl-4 text-right font-semibold whitespace-nowrap tabular-nums"), "ช่องตัวเลขจำนวนต้องไม่ตัดบรรทัด");
});
