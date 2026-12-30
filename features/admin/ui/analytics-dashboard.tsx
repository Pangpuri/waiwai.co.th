import Link from "next/link";

import { SITE } from "@/lib/site";
import {
  chartBucketsOf,
  chartTickIndexes,
  sumClicks,
  type AnalyticsMetric,
  type AnalyticsReport,
  type ClickEventType,
  type DailyMetric,
} from "@/lib/analytics/model";
import type { adminAnalytics as thAdminAnalytics } from "@/lib/i18n/messages/areas/th/adminAnalytics";

type AnalyticsStrings = typeof thAdminAnalytics;
type Marketplace = (typeof SITE.marketplaces)[number];

function dayLabel(day: string, period: AnalyticsReport["period"]): string {
  const monthDate = new Date(`${day}-01T12:00:00+07:00`);
  const exactDate = new Date(`${day}T12:00:00+07:00`);
  if (period === "year") {
    return new Intl.DateTimeFormat("th-TH", { month: "short" }).format(monthDate);
  }
  if (period === "month") {
    /* Up to 31 bars: day number only keeps ticks compact on narrow screens. */
    return new Intl.DateTimeFormat("th-TH", { day: "numeric" }).format(exactDate);
  }
  return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short" }).format(exactDate);
}

function fullDayLabel(day: string): string {
  return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(`${day}T12:00:00+07:00`),
  );
}

function aggregateMetrics(metrics: readonly AnalyticsMetric[]): readonly AnalyticsMetric[] {
  const aggregated = new Map<string, AnalyticsMetric>();
  for (const metric of metrics) {
    const key = `${metric.type}:${metric.source}:${metric.targetId}`;
    const previous = aggregated.get(key);
    aggregated.set(key, {
      ...metric,
      day: "",
      clicks: (previous?.clicks ?? 0) + metric.clicks,
    });
  }
  return [...aggregated.values()].sort((left, right) => right.clicks - left.clicks || left.label.localeCompare(right.label));
}

function marketplaceById(id: string): Marketplace | undefined {
  return SITE.marketplaces.find((marketplace) => marketplace.id === id);
}

function sourceLabel(source: AnalyticsMetric["source"], strings: AnalyticsStrings): string {
  return strings.sourceLabels[source];
}

function eventLabel(type: ClickEventType, strings: AnalyticsStrings): string {
  return strings.eventLabels[type];
}

function marketplaceLabel(marketplace: Marketplace, strings: AnalyticsStrings): string {
  return strings.marketplaceLabels[marketplace.id];
}

function summaryFor(type: ClickEventType, metrics: readonly AnalyticsMetric[]): number {
  return sumClicks(metrics.filter((metric) => metric.type === type));
}

function TrendChart({
  daily,
  period,
  title,
  metric,
  noData,
  strings,
}: {
  readonly daily: readonly DailyMetric[];
  readonly period: AnalyticsReport["period"];
  readonly title: string;
  readonly metric: "clicks" | "pageViews";
  readonly noData: string;
  readonly strings: AnalyticsStrings;
}) {
  const buckets = chartBucketsOf(daily, period);
  const maxValue = Math.max(1, ...buckets.map((bucket) => bucket[metric]));
  const total = buckets.reduce((sum, bucket) => sum + bucket[metric], 0);
  const peak = buckets.reduce<DailyMetric | null>(
    (best, bucket) => (best === null || bucket[metric] > best[metric] ? bucket : best),
    null,
  );
  const peakValue = peak === null ? 0 : peak[metric];
  const showBarValues = buckets.length <= 7;
  const tickIndexes = new Set(
    buckets.length <= 12 ? buckets.map((_bucket, index) => index) : chartTickIndexes(buckets.length, 8),
  );
  const totalText = strings.chartTotal.replace("{value}", total.toLocaleString("th-TH"));
  const peakText =
    peak === null || peakValue === 0
      ? null
      : strings.chartPeak
          .replace("{value}", peakValue.toLocaleString("th-TH"))
          .replace("{date}", dayLabel(peak.day, period));

  return (
    <div className="border-line flex min-w-0 flex-col gap-2 border-t pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-fg text-sm font-semibold">{title}</h3>
        {total > 0 ? (
          <p className="text-fg-muted text-[11px]">
            {totalText}
            {peakText === null ? null : ` · ${peakText}`}
          </p>
        ) : null}
      </div>
      {total === 0 ? (
        <p className="text-fg-muted text-sm">{noData}</p>
      ) : (
        <ol aria-label={title} className="flex w-full items-stretch gap-px px-2 sm:gap-1">
          {buckets.map((bucket, index) => {
            const value = bucket[metric];
            const height = value === 0 ? 0 : Math.max(3, (value / maxValue) * 100);
            const pointText = strings.chartPoint
              .replace("{date}", fullDayLabel(bucket.day))
              .replace("{value}", value.toLocaleString("th-TH"));
            const showLabel = tickIndexes.has(index);
            return (
              <li key={bucket.day} title={pointText} className="flex min-w-0 flex-1 flex-col items-center">
                <span className="sr-only">{pointText}</span>
                <span aria-hidden="true" className="text-fg-muted flex h-4 items-end text-[10px] leading-none">
                  {showBarValues && value > 0 ? value.toLocaleString("th-TH") : ""}
                </span>
                <div aria-hidden="true" className="flex h-28 w-full items-end justify-center sm:h-32">
                  <div className="bg-brand-red w-full max-w-8 rounded-t-sm" style={{ height: `${height}%` }} />
                </div>
                <span aria-hidden="true" className="text-fg-muted flex h-5 items-center whitespace-nowrap text-[10px] leading-none">
                  {showLabel ? dayLabel(bucket.day, period) : ""}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export function AnalyticsDashboard({
  report,
  collectorConfigured,
  canExport,
  strings,
}: {
  readonly report: AnalyticsReport | null;
  readonly collectorConfigured: boolean;
  /** ผู้ดูรายงานมีสิทธิ์ส่งออก CSV หรือไม่ (HR ดูบนหน้าจอได้แต่ส่งออกไม่ได้) */
  readonly canExport: boolean;
  readonly strings: AnalyticsStrings;
}) {
  if (report === null) {
    return (
      <section className="border-line bg-surface flex min-w-0 flex-col gap-3 rounded-2xl border p-4 sm:p-6">
        <h2 className="text-fg text-lg font-semibold">{strings.title}</h2>
        <p className="text-fg-muted text-sm">{strings.databaseMissing}</p>
      </section>
    );
  }

  const metrics = aggregateMetrics(report.metrics);
  const platformTotals = new Map<Marketplace["platform"], number>();
  for (const metric of metrics) {
    if (metric.type !== "store_click") continue;
    const marketplace = marketplaceById(metric.targetId);
    if (marketplace !== undefined) {
      platformTotals.set(marketplace.platform, (platformTotals.get(marketplace.platform) ?? 0) + metric.clicks);
    }
  }

  const platforms = [...new Set(SITE.marketplaces.map((marketplace) => marketplace.platform))];
  const exportHref = `/admin/analytics/export?period=${encodeURIComponent(report.period)}`;
  const marketRows = SITE.marketplaces.map((marketplace) => {
    const metric = metrics.find((item) => item.type === "store_click" && item.targetId === marketplace.id);
    return {
      key: marketplace.id,
      label: marketplaceLabel(marketplace, strings),
      source: "home" as const,
      type: "store_click" as const,
      clicks: metric?.clicks ?? 0,
    };
  });
  const otherRows = metrics
    .filter((metric) => metric.type !== "store_click")
    .map((metric) => ({
      key: `${metric.type}:${metric.source}:${metric.targetId}`,
      label: metric.type === "site_view" ? strings.siteLabel : metric.label,
      source: metric.source,
      type: metric.type,
      clicks: metric.clicks,
    }));
  const rows = [...marketRows, ...otherRows].sort((left, right) => right.clicks - left.clicks || left.label.localeCompare(right.label));

  return (
    <section className="border-line bg-surface flex min-w-0 flex-col gap-4 rounded-2xl border p-4 sm:p-6">
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-fg text-lg font-semibold">{strings.title}</h2>
          <p className="text-fg-muted text-xs break-words">
            {strings.range.replace("{from}", report.from).replace("{through}", report.through)}
          </p>
        </div>
        {canExport ? (
          <Link
            href={exportHref}
            className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring shrink-0 rounded-xl border px-3 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none"
          >
            {strings.export}
          </Link>
        ) : null}
      </header>

      <div className="flex min-w-0 flex-wrap items-end gap-3">
        <form action="/admin" method="get" className="flex w-full min-w-0 flex-wrap items-end gap-2 sm:w-auto">
          <label htmlFor="analytics-period" className="text-fg-muted w-full text-xs font-semibold sm:w-auto">
            {strings.periodLabel}
          </label>
          <select
            id="analytics-period"
            name="analyticsPeriod"
            defaultValue={report.period}
            className="border-line-strong bg-surface text-fg focus-visible:ring-ring min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none sm:flex-none"
          >
            <option value="week">{strings.periodWeek}</option>
            <option value="month">{strings.periodMonth}</option>
            <option value="year">{strings.periodYear}</option>
          </select>
          <button
            type="submit"
            className="bg-brand-red text-on-brand focus-visible:ring-ring shrink-0 rounded-lg px-3 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none"
          >
            {strings.applyPeriod}
          </button>
        </form>
      </div>

      {!collectorConfigured ? (
        <p className="border-line bg-surface-raised text-fg-muted rounded-xl border p-3 text-xs" role="status">
          {strings.collectorDisabled}
        </p>
      ) : null}

      <p className="text-fg-muted min-w-0 text-xs break-words">{strings.metricMeaning}</p>

      <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {(["site_view", "store_click", "news_click", "recipe_click", "careers_view", "career_apply"] as const).map((type) => (
          <article key={type} className="border-line bg-surface-raised min-w-0 rounded-xl border p-3">
            <h3 className="text-fg-muted text-[11px] leading-tight font-semibold sm:text-xs">{eventLabel(type, strings)}</h3>
            <p className="text-fg mt-1 text-lg font-bold sm:text-xl">{summaryFor(type, metrics).toLocaleString("th-TH")}</p>
          </article>
        ))}
      </div>

      <div className="border-line flex min-w-0 flex-col gap-3 border-t pt-4">
        <h3 className="text-fg text-sm font-semibold">{strings.platformTotals}</h3>
        <ul className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {platforms.map((platform) => (
            <li
              key={platform}
              className="border-line bg-surface-raised flex min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs sm:text-sm"
            >
              <span className="text-fg min-w-0 break-words">{strings.platformLabels[platform]}</span>
              <span className="text-fg shrink-0 font-semibold">{(platformTotals.get(platform) ?? 0).toLocaleString("th-TH")}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <TrendChart
          daily={report.daily}
          period={report.period}
          title={strings.pageViewsChartTitle}
          metric="pageViews"
          noData={strings.noData}
          strings={strings}
        />
        <TrendChart
          daily={report.daily}
          period={report.period}
          title={strings.clicksChartTitle}
          metric="clicks"
          noData={strings.noData}
          strings={strings}
        />
      </div>

      <div className="border-line flex min-w-0 flex-col gap-3 border-t pt-4">
        <h3 className="text-fg text-sm font-semibold">{strings.breakdownTitle}</h3>
        {rows.length === 0 ? (
          <p className="text-fg-muted text-sm">{strings.noData}</p>
        ) : (
          <>
            <ul className="flex min-w-0 flex-col gap-2 sm:hidden">
              {rows.map((row) => (
                <li key={row.key} className="border-line bg-surface-raised flex min-w-0 flex-col gap-1 rounded-xl border p-3">
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <p className="text-fg min-w-0 text-sm font-semibold break-words">{row.label}</p>
                    <p className="text-fg shrink-0 text-sm font-bold">{row.clicks.toLocaleString("th-TH")}</p>
                  </div>
                  <p className="text-fg-muted text-xs break-words">
                    {eventLabel(row.type, strings)} · {sourceLabel(row.source, strings)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="hidden min-w-0 overflow-x-auto sm:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="text-fg-muted">
                    <th scope="col" className="py-2 pr-3 font-semibold whitespace-nowrap">
                      {strings.columnType}
                    </th>
                    <th scope="col" className="py-2 pr-3 font-semibold whitespace-nowrap">
                      {strings.columnItem}
                    </th>
                    <th scope="col" className="py-2 pr-3 font-semibold whitespace-nowrap">
                      {strings.columnSource}
                    </th>
                    {/* คอลัมน์ "จำนวน": กว้างขั้นต่ำ + ห้ามตัดคำ เพื่อไม่ให้หัวตารางขึ้นบรรทัดใหม่/ขาดตัวอักษร */}
                    <th scope="col" className="w-28 min-w-[7rem] py-2 pl-4 text-right font-semibold whitespace-nowrap">
                      {strings.columnClicks}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.key} className="border-line border-t">
                      <td className="text-fg-muted py-2 pr-3">{eventLabel(row.type, strings)}</td>
                      <td className="text-fg py-2 pr-3">{row.label}</td>
                      <td className="text-fg-muted py-2 pr-3">{sourceLabel(row.source, strings)}</td>
                      <td className="text-fg py-2 pl-4 text-right font-semibold whitespace-nowrap tabular-nums">
                        {row.clicks.toLocaleString("th-TH")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
