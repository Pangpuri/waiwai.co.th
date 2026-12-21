import Image from "next/image";

import { fillTemplate } from "@/lib/i18n/template";
import {
  productAllergensOf,
  productDetailsOf,
  productGroupOf,
  productHasDetails,
  productNameOf,
  productNetWeightOf,
  productPackagingOf,
  productTaglineOf,
} from "@/lib/products/display";
import type { Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/messages/th";
import type { ProductRecord } from "@/lib/products/repository";
import { isUpdatedThisBangkokMonth } from "@/lib/date/updated-this-month";
import { NewBadge } from "@/features/shell/ui/new-badge";

/**
 * รายการสินค้าในหมวด — ส่วนที่แสดง **ข้อมูลที่นำเข้าจากเว็บเดิม** (S3 ส่วนที่ 3 · รอบที่ 103)
 *
 * ทำไมเป็น Server Component + `<details>`
 * - ไม่เพิ่ม JS ให้หน้าเว็บ (โปรเจกต์นี้เลี่ยง client component เมื่อทำได้ — เทียบกับบล็อก `recipeCards` รอบที่ 101)
 * - เปิด/ปิดรายละเอียดสินค้าได้ด้วย HTML ล้วน ทำงานแม้ปิด JS
 *
 * ⚠️ ข้อมูลทั้งหมดมาจากฐานข้อมูล (นำเข้าจากเว็บเดิม) — **ห้ามแต่งเพิ่มในหน้าจอ**
 * ⚠️ ชื่ออังกฤษว่างได้ (เว็บเดิมไม่มี) ⇒ ถอยไปใช้ชื่อไทยเสมอ
 */

export type ProductListStrings = {
  readonly title: string;
  readonly count: string;
  readonly details: string;
  readonly ingredients: string;
  readonly ingredientName: string;
  readonly ingredientNameEn: string;
  readonly ingredientPercent: string;
  readonly allergens: string;
  readonly netWeight: string;
  readonly fda: string;
  readonly packaging: string;
  readonly noImage: string;
  readonly newBadge: string;
};

export function productListStringsOf(page: Messages["productsPage"]): ProductListStrings {
  return {
    title: page.dbListTitle,
    count: page.dbListCount,
    details: page.dbDetails,
    ingredients: page.dbIngredients,
    ingredientName: page.dbIngredientName,
    ingredientNameEn: page.dbIngredientNameEn,
    ingredientPercent: page.dbIngredientPercent,
    allergens: page.dbAllergens,
    netWeight: page.dbNetWeight,
    fda: page.dbFda,
    packaging: page.dbPackaging,
    noImage: page.dbNoImage,
    newBadge: page.dbNewBadge,
  };
}

/*
  เลือกข้อความตามภาษา — ตรรกะอยู่ที่ `lib/products/display.ts` (ที่เดียวของทั้งระบบ · รอบที่ 141)
  ⚠️ เคยพลาด: `taglineEn`/`details` ฯลฯ ถูกอ่านเป็นภาษาไทยตรง ๆ ⇒ ผู้อ่าน EN ไม่เห็นค่าที่กรอกไว้
*/

function SpecRow({ label, value }: { readonly label: string; readonly value: string }) {
  if (value === "") return null;
  return (
    <div className="flex gap-2">
      <dt className="text-fg-muted w-28 shrink-0 text-xs font-semibold">{label}</dt>
      <dd className="text-fg text-sm">{value}</dd>
    </div>
  );
}

export function ProductListSection({
  products,
  language,
  strings,
  showHeader = true,
  backgroundClass = "block-theme-product-section",
}: {
  readonly products: readonly ProductRecord[];
  readonly language: Locale;
  readonly strings: ProductListStrings;
  /** false = ใช้ในแท็บ (ผู้เรียกแสดงหัวข้อ/จำนวนเอง) */
  readonly showHeader?: boolean;
  /** สีพื้นของส่วน — จาก admin/product-categories (ค่าเริ่มต้น = ตามธีมเดิม) */
  readonly backgroundClass?: string;
}) {
  if (products.length === 0) return null;

  return (
    <section
      className={`${backgroundClass} border-line border-t`}
      aria-labelledby={showHeader ? "product-list-title" : undefined}
    >
      <div className="container-site py-12 lg:py-16">
        {showHeader ? (
          <>
            <h2 id="product-list-title" className="text-fg text-2xl font-bold lg:text-3xl">
              {strings.title}
            </h2>
            <p className="text-fg-muted mt-1 text-sm">{fillTemplate(strings.count, { count: products.length })}</p>
          </>
        ) : null}

        {/*
          ⚠️ บทเรียน 2026-10-17 (เจ้าของ: "มุมมองมือถือ … รายละเอียดสินค้าล้นจอ"): กริดต้องมี **คอลัมน์ขั้นต่ำแบบหดได้**
          (`grid-cols-1` = `minmax(0, 1fr)`) — เดิมปล่อยเป็นคอลัมน์อัตโนมัติ ⇒ การ์ดขยายตามตารางส่วนผสม `min-w-[26rem]`
          ⇒ ที่ 390px หน้าเว็บกว้าง 496px (ล้นแนวนอน) · ตอนนี้ตารางเลื่อนในกรอบ `overflow-x-auto` ของการ์ดแทน
        */}
        <ul className={`product-card-grid grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 ${showHeader ? "mt-8" : ""}`}>
          {products.map((product) => {
            const label = productNameOf(product, language);
            const group = productGroupOf(product, language);
            const tagline = productTaglineOf(product, language);
            const details = productDetailsOf(product, language);
            const netWeight = productNetWeightOf(product, language);
            const packaging = productPackagingOf(product, language);
            const allergens = productAllergensOf(product, language);
            /* รอบ 342: ไม่มีข้อมูลในกล่อง = ไม่แสดง dropdown (สินค้าส่งออกบางตัวมีแค่ชื่อ/ภาพ) */
            const hasDetails = productHasDetails(product, language);
            /* ป้าย "ใหม่" อิงวันเผยแพร่สินค้า ไม่ใช่วันแก้ไข */
            const isNewThisMonth = isUpdatedThisBangkokMonth(product.publishedAt, new Date());

            /* `min-w-0` = การ์ดยอมหดต่ำกว่า min-content ของตารางส่วนผสม (กันล้นจอบนมือถือ) */
            return (
              <li key={product.id} className="border-line bg-bg flex min-w-0 flex-col rounded-2xl border p-4">
                {product.imagePath === null ? (
                  <p className="text-fg-muted flex h-40 items-center justify-center text-xs">{strings.noImage}</p>
                ) : (
                  <Image
                    src={product.imagePath}
                    alt={label}
                    width={product.imageWidth ?? 480}
                    height={product.imageHeight ?? 480}
                    sizes="(max-width: 640px) 80vw, 300px"
                    className="mx-auto h-40 w-auto max-w-full object-contain"
                  />
                )}

                <div className="mt-3 flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-fg text-base leading-snug font-semibold">{label}</h3>
                  {isNewThisMonth ? <NewBadge label={strings.newBadge} /> : null}
                </div>
                {group === "" ? null : <p className="text-fg-muted mt-0.5 text-xs">{group}</p>}

                {hasDetails ? (
                  <details className="product-card-details border-line mt-3 rounded-xl border px-3 py-2">
                    <summary className="product-card-details-summary text-fg focus-visible:ring-ring flex cursor-pointer items-center justify-between gap-2 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none">
                      {strings.details}
                    </summary>

                    <div className="product-card-details-body mt-3 flex flex-col gap-4">
                      {tagline === "" ? null : <p className="text-fg text-sm">{tagline}</p>}

                      {product.ingredients.length === 0 ? null : (
                        <div>
                          <p className="text-fg-muted text-xs font-semibold">{strings.ingredients}</p>
                          <div className="mt-1 overflow-x-auto">
                            <table className="w-full min-w-[26rem] border-collapse text-left text-xs">
                              <thead>
                                <tr className="text-fg-muted">
                                  <th scope="col" className="border-line border-b py-1 pr-2 font-semibold">
                                    {strings.ingredientName}
                                  </th>
                                  <th scope="col" className="border-line border-b py-1 pr-2 font-semibold">
                                    {strings.ingredientNameEn}
                                  </th>
                                  <th scope="col" className="border-line border-b py-1 font-semibold">
                                    {strings.ingredientPercent}
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {product.ingredients.map((ingredient, index) => (
                                  <tr key={`${product.id}-${index}`}>
                                    <td className="border-line text-fg border-b py-1 pr-2">{ingredient.nameTh}</td>
                                    <td className="border-line text-fg-muted border-b py-1 pr-2">{ingredient.nameEn}</td>
                                    <td className="border-line text-fg border-b py-1">{ingredient.percentText}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      <dl className="flex flex-col gap-1">
                        <SpecRow label={strings.netWeight} value={netWeight} />
                        <SpecRow label={strings.fda} value={product.fdaNumber} />
                        <SpecRow label={strings.packaging} value={packaging} />
                        <SpecRow label={strings.allergens} value={allergens} />
                      </dl>

                      {details === "" ? null : (
                        <p className="text-fg-muted text-xs leading-relaxed">{details}</p>
                      )}
                    </div>
                  </details>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
