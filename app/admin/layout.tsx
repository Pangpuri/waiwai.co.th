import type { Metadata } from "next";
import type { ReactNode } from "react";

import "../globals.css";

import { logoutAction } from "@/app/admin/actions";
import { roleLabelOf } from "@/features/admin/rbac-labels";
import { AdminToastHost } from "@/features/admin/ui/admin-toast";
import { AdminSidebar, type AdminNavGroup } from "@/features/admin/ui/admin-sidebar";
import { MaintenanceBypassPing } from "@/features/admin/ui/maintenance-bypass-ping";
import { SiteThemeProvider } from "@/features/admin/ui/site-theme-provider";
import { getSessionUser } from "@/lib/auth/dal";
import { can, type AdminPermission } from "@/lib/auth/roles";
import { loadThemeConfigForEditing } from "@/lib/chrome/loader";
import { defaultThemeConfig } from "@/lib/chrome/theme";
import { getMessagesFor } from "@/lib/i18n/dictionaries";
import { isMaintenanceEnabled } from "@/lib/maintenance/plan";

/**
 * Layout ของหลังบ้าน — เป็น layout ชั้นนอกสุดของเส้นทาง `/admin`
 *
 * จุดที่ตั้งใจให้ต่างจากหน้าเว็บสาธารณะ
 * - **ไม่ใช้ header/footer/ป๊อปอัพของเว็บสาธารณะ** (หลังบ้านเป็นเครื่องมือ ไม่ใช่หน้าบ้าน)
 * - **ตั้ง `robots: noindex`** — เครื่องค้นหาไม่ต้องรู้ว่ามีหน้าล็อกอินอยู่ (กติกาใน DoD ข้อ "ตรวจมือ")
 * - **ไม่เติม prefix ภาษาใน URL** — `lib/i18n/config.ts` มี `/admin` อยู่ใน `PROXY_BYPASS_PREFIXES` แล้ว
 * - ใช้พจนานุกรมชุดไทย (ผู้ใช้หลังบ้านเป็นทีมพนักงานไทย) · `areas/en/admin.ts` เตรียมไว้เมื่อต้องการสลับภาษา
 *
 * แถบเมนูด้านบน (เพิ่มรอบที่ 37 ตามคำถามผู้ใช้ "คลิกที่ในหน้าตั้งค่าได้เลยไหม")
 * - ให้ **คลิกจากทุกหน้าจอหลังบ้าน** ไปยังหน้าจอแก้ไขต่าง ๆ ได้ ไม่ต้องพิมพ์ URL เอง
 * - แสดงเฉพาะเมื่อ **ล็อกอินแล้ว** ⇒ หน้า `/admin/login` ไม่มีเมนู (ไม่ชวนสับสน)
 */
export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessagesFor("th");
  return {
    title: messages.admin.brand,
    description: messages.admin.loginTitle,
    robots: { index: false, follow: false },
  };
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const messages = await getMessagesFor("th");
  const user = await getSessionUser();
  const themeConfig = user === null ? defaultThemeConfig() : await loadThemeConfigForEditing();

  /*
    เมนูด้านข้าง (รอบที่ 156 · คำสั่งเจ้าของ) — จัดกลุ่มตามลำดับ: เนื้อหาเว็บไซต์ → จัดการข้อมูล → ระบบ
    ⚠️ navbar ด้านบนยังอยู่ (เจ้าของสั่งเก็บไว้ก่อน แล้วค่อยประเมินว่าส่วนไหนซ้ำ/ตัดได้)
    ⚠️ ที่นี่ลิสต์ครบ — ตัวกรองสิทธิ์ทำด้านล่าง (`can`) เหมือนเมนูบน
  */
  const sidebarGroups: readonly AdminNavGroup[] = [
    {
      id: "content",
      label: messages.admin.navGroupContent,
      items: [
        { href: "/admin/builder/chrome", label: messages.admin.navChrome },
        { href: "/admin/hero", label: messages.admin.navHero },
        { href: "/admin/builder/home", label: messages.admin.navHome },
        { href: "/admin/builder/about", label: messages.admin.navAbout },
        /* รอบที่ 262 (มติเจ้าของ): "ใบรับรองมาตรฐาน" ต่อจาก "บริษัท" ตามลำดับเมนูหน้าบ้าน */
        { href: "/admin/builder/certifications", label: messages.admin.navCertifications },
        { href: "/admin/builder/executives", label: messages.admin.navExecutives },
        /* รอบที่ 264 (มติเจ้าของ D25): "หมวดสินค้า" ต่อจาก "คณะผู้บริหาร" เหนือ "สินค้า" ตามที่สั่งไว้ */
        { href: "/admin/product-categories", label: messages.adminCategories.navLabel },
        { href: "/admin/products", label: messages.admin.navProducts },
        { href: "/admin/recipes", label: messages.admin.navRecipes },
        { href: "/admin/news", label: messages.admin.navNews },
        /* รอบที่ 265/266 (มติเจ้าของ D26): "ประกาศรับสมัครงาน" — หลังถอดตัวสร้างหน้า careers ออกแล้ว */
        { href: "/admin/careers", label: messages.adminCareers.navLabel },
        { href: "/admin/builder/contact", label: messages.admin.navContact },
        /* รอบ 428: หน้า "ส่วนท้ายเว็บ" (รางวัล · FAQ · ประชาสัมพันธ์) — แก้ได้แบบบล็อก */
        { href: "/admin/builder/awards", label: messages.admin.navAwards },
        { href: "/admin/builder/faq", label: messages.admin.navFaq },
        { href: "/admin/builder/pr", label: messages.admin.navPr },
      ],
    },
    {
      id: "data",
      label: messages.admin.navGroupData,
      items: [
        { href: "/admin/media", label: messages.admin.mediaTitle },
        { href: "/admin/inbox", label: messages.admin.inboxTitle },
        { href: "/admin/preview-links", label: messages.admin.previewLinkTitle },
        { href: "/admin/trash", label: messages.admin.trashTitle },
      ],
    },
    {
      id: "system",
      label: messages.admin.navGroupSystem,
      items: [
        { href: "/admin", label: messages.admin.dashboardTitle },
        { href: "/admin/manual", label: messages.admin.navManual },
        { href: "/admin/activity", label: messages.admin.activityTitle },
        { href: "/admin/settings", label: messages.admin.settingsTitle },
        { href: "/admin/users", label: messages.admin.rbacUsersTitle },
        { href: "/admin/account", label: messages.admin.navAccount },
      ],
    },
  ];

  /* สิทธิ์ของแต่ละลิงก์ในเมนูด้านข้าง (ให้ตรงกับเมนูด้านบน — ซ่อนเฉพาะที่ไม่ควรกด ไม่ใช่มาตรการความปลอดภัย) */
  const sidebarPermission: Readonly<Record<string, AdminPermission>> = {
    "/admin": "overview",
    "/admin/builder/chrome": "presets",
    "/admin/careers": "careers",
    "/admin/media": "media",
    "/admin/inbox": "inbox",
    "/admin/preview-links": "preview",
    "/admin/trash": "trash",
    "/admin/settings": "settings",
    "/admin/users": "users",
    "/admin/account": "account",
    "/admin/manual": "manual",
  };

  const visibleGroups: readonly AdminNavGroup[] = sidebarGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => user !== null && can(user.role, sidebarPermission[item.href] ?? "content")),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <html lang="th" data-site-theme={themeConfig.siteTheme}>
      <body className="bg-bg-cream text-fg min-h-dvh antialiased">
        {/* ต่ออายุ "บัตรผ่านดูเว็บระหว่างปิดปรับปรุง" — ทำงานเฉพาะเมื่อเปิดโหมด (รอบที่ 96) */}
        <MaintenanceBypassPing
          enabled={user !== null && can(user.role, "content") && isMaintenanceEnabled(process.env)}
        />
        <SiteThemeProvider initialThemeConfig={themeConfig}>
          {user === null ? (
            children
          ) : (
            /* Sidebar ด้านซ้าย (รอบที่ 156) + เนื้อหาด้านขวา — หน้าล็อกอิน (user = null) ไม่มีเมนู */
            <div className="flex flex-col lg:flex-row lg:items-start">
              <AdminSidebar
                groups={visibleGroups}
                logoutAction={logoutAction}
                strings={{
                toggleOpen: messages.admin.navToggleOpen,
                toggleClose: messages.admin.navToggleClose,
                navLabel: messages.admin.navLabel,
                roleHint: messages.admin.navRoleHint,
                /* รอบที่ 242: ย้ายจากแถบด้านบนที่ถูกถอดออก (กันข้อมูลบัญชีหาย) */
                brand: messages.admin.brand,
                account: `${user.email} · ${roleLabelOf(user.role, messages.admin)}`,
                logout: messages.admin.logout,
                tooltipAriaLabel: messages.admin.tooltipAriaLabel,
                tooltipTitle: messages.admin.tooltipTitle,
                tooltipHeading: messages.admin.tooltipHeading,
                tips: {
                  "/admin": messages.admin.tipDashboard,
                  "/admin/builder/chrome": messages.admin.tipChrome,
                  "/admin/hero": messages.admin.tipHero,
                  "/admin/builder/home": messages.admin.tipHome,
                  "/admin/builder/about": messages.admin.tipAbout,
                  "/admin/builder/certifications": messages.admin.tipCertifications,
                  "/admin/builder/executives": messages.admin.tipExecutives,
                  "/admin/product-categories": messages.admin.tipCategories,
                  "/admin/products": messages.admin.tipProducts,
                  "/admin/recipes": messages.admin.tipRecipes,
                  "/admin/news": messages.admin.tipNews,
                  "/admin/careers": messages.admin.tipCareers,
                  "/admin/builder/contact": messages.admin.tipContact,
                  "/admin/builder/awards": messages.admin.tipAwards,
                  "/admin/builder/faq": messages.admin.tipFaq,
                  "/admin/builder/pr": messages.admin.tipPr,
                  "/admin/media": messages.admin.tipMedia,
                  "/admin/inbox": messages.admin.tipInbox,
                  "/admin/preview-links": messages.admin.tipPreviewLinks,
                  "/admin/trash": messages.admin.tipTrash,
                  "/admin/manual": messages.admin.tipManual,
                  "/admin/activity": messages.admin.tipActivity,
                  "/admin/settings": messages.admin.tipSettings,
                  "/admin/users": messages.admin.tipUsers,
                  "/admin/account": messages.admin.tipAccount,
                },
                }}
              />
              <div className="min-w-0 flex-1">{children}</div>
              {/* ข้อความผลการบันทึก/ลบของทุกจอหลังบ้าน — ลอยมุมจอ ไม่ดันเนื้อหา (รอบ 337) */}
              <AdminToastHost dismissLabel={messages.admin.toastDismiss} />
            </div>
          )}
        </SiteThemeProvider>
      </body>
    </html>
  );
}
