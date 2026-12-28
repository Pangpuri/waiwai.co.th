import { SITE } from "@/lib/site";
import { LOCALES } from "@/lib/i18n/config";
import { getMessagesFor } from "@/lib/i18n/dictionaries";
import { countNews, listNewsSourceIds, NEWS_PER_PAGE } from "@/lib/news/repository";
import { defaultPages } from "@/lib/pages/model";
import { listPages } from "@/lib/pages/repository";
import { builtInCategorySlugs } from "@/lib/products/categories";
import { listProductDetailPagePaths, listPublicCategorySlugs } from "@/lib/products/repository";
import {
  buildNewsSitemapEntries,
  buildProductCategorySitemapEntries,
  buildSitemapEntries,
} from "@/lib/site-settings/sitemap";

/**
 * `npm run indexnow` หรือ `node --import ./scripts/alias-hook.mjs scripts/indexnow.ts`
 *
 * ส่งรายการ URL ทั้งหมดในเว็บไซต์ (จาก Sitemap) ไปยัง IndexNow (Bing, Yandex, ฯลฯ)
 * ตัวเลือก:
 *   --url=https://… (ส่งเฉพาะ URL นี้เดี่ยวๆ)
 *   --all (ส่ง URL ทั้งหมดจาก Sitemap ของเว็บไซต์)
 */

type Options = {
  readonly singleUrl?: string;
  readonly submitAll: boolean;
};

function parseArgs(argv: readonly string[]): Options {
  let singleUrl: string | undefined;
  let submitAll = false;

  for (const arg of argv) {
    if (arg.startsWith("--url=")) {
      singleUrl = arg.slice("--url=".length).trim();
    } else if (arg === "--all") {
      submitAll = true;
    }
  }

  return { singleUrl, submitAll };
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const apiKey = "44a7b6da809e42b996d33048bb8d0441";
  const host = new URL(SITE.url).host;
  const keyLocation = `${SITE.url}/${apiKey}.txt`;

  let urlList: string[] = [];

  if (options.singleUrl) {
    urlList = [options.singleUrl];
  } else if (options.submitAll) {
    console.log("กำลังสร้างรายการ URL จาก Sitemap...");
    const messages = await getMessagesFor("th");
    const [pages, sourceIds, totalNews, categorySlugs, productDetailPaths] = await Promise.all([
      listPages(defaultPages(messages)),
      listNewsSourceIds(),
      countNews(),
      listPublicCategorySlugs(),
      listProductDetailPagePaths(),
    ]);

    const productPaths = categorySlugs.length > 0 ? categorySlugs : builtInCategorySlugs();
    const productDetailPageIds =
      productDetailPaths.size > 0 ? [...productDetailPaths.keys()] : [];

    const pageCount = Math.max(1, Math.ceil(totalNews / NEWS_PER_PAGE));
    const entries = [
      ...buildSitemapEntries({ siteUrl: SITE.url, pages, locales: LOCALES, skipPageIds: productDetailPageIds }),
      ...buildProductCategorySitemapEntries({ siteUrl: SITE.url, locales: LOCALES, slugs: productPaths }),
      ...buildNewsSitemapEntries({ siteUrl: SITE.url, locales: LOCALES, sourceIds, pageCount }),
    ];

urlList = [...new Set(entries.map((e) => e.url))]; // กัน URL ซ้ำไปในตัว
} else {
  // Default: หน้าหลักและหมวดสำคัญ (อ้างอิงจาก SITE.url เพื่อไม่ให้ host เพี้ยน)
  const paths = [
    "",
    "/th",
    "/en",
    "/th/products",
    "/en/products",
    "/th/news",
    "/en/news",
    "/th/contact",
    "/en/contact",
    "/th/about",
    "/en/about",
    "/th/about/certifications",
    "/en/about/certifications",
    "/th/about/executives",
    "/en/about/executives",
    "/th/recipes",
    "/en/recipes",
    "/th/careers",
    "/en/careers",
  ];
  urlList = paths.map((p) => `${SITE.url}${p}`);
}
  console.log(`กำลังส่ง URL ${urlList.length} รายการไปยัง IndexNow...`);
  console.log(`Host: ${host}`);
  console.log(`KeyLocation: ${keyLocation}`);

  const payload = {
    host,
    key: apiKey,
    keyLocation,
    urlList,
  };

  const response = await fetch("https://api.indexnow.org/IndexNow", {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
    },
    body: JSON.stringify(payload),
  });

  console.log(`Response Status: ${response.status} ${response.statusText}`);
  const text = await response.text();
  if (text) {
    console.log("Response Body:", text);
  }

  if (response.ok || response.status === 200 || response.status === 202) {
    console.log("✅ ส่งข้อมูลไปยัง IndexNow สำเร็จเรียบร้อย!");
  } else {
    console.error("❌ การส่งข้อมูลไปยัง IndexNow ล้มเหลว");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("เกิดข้อผิดพลาด:", err);
  process.exit(1);
});
