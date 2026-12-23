/**
 * Dictionary area: /cookie-policy (cookie policy)
 *
 * The list of cookies/localStorage keys comes from `lib/cookie-policy.ts`
 * (the real key constants). This file explains what each item is used for
 * and how long it is kept.
 */
import type { CookiePolicyItemId, CookiePolicyKindLabels, CookiePolicyScopeLabels } from "@/lib/cookie-policy";

const kindLabels: CookiePolicyKindLabels = {
  cookie: "Cookie",
  localStorage: "localStorage",
};

const scopeLabels: CookiePolicyScopeLabels = {
  public: "Site visitors",
  staff: "Admin staff",
};

export const cookiePolicyPage = {
  meta: {
    title: "Cookie policy",
    description:
      "How www.waiwai.co.th uses cookies and browser storage — what we use, why, how long it lasts, and how you can manage it.",
  },
  eyebrow: "Cookies",
  title: "Cookie policy",
  intro:
    "www.waiwai.co.th uses cookies and browser storage as needed to operate the site, remember the choices you make, and analyse usage through Microsoft Clarity **only when you click \"Accept all\"**. We do not use cookies for marketing, advertising, or cross-site tracking.",

  summaryTitle: "In short",
  summaryBody:
    "This site uses Microsoft Clarity (heatmaps and session replay) only when you click \"Accept all\". If you choose \"Essential only\", the Clarity script is never loaded. We do not share data with Microsoft Ads. We also count public page openings and selected clicks as first-party daily aggregates on the server, without cookies or identifying visitors.",

  whatTitle: "What cookies and localStorage are",
  whatBody:
    "A cookie is a small piece of data a website asks your browser to store and sends back when you visit again. localStorage is browser storage that remains after you close a tab, but is not sent to the server automatically. We use both as listed below.",

  itemsTitle: "What we use",
  itemsIntro: "This table lists everything the site currently uses.",
  tableName: "Name / type",
  tablePurpose: "Purpose",
  tableDuration: "Kept for",
  tableScope: "Used by",
  kindLabels,
  scopeLabels,
  items: {
    adminSession: {
      purpose: "Authenticate and keep the administrator session active",
      duration: "Up to 8 hours",
    },
    maintenanceBypass: {
      purpose: "Let an authorised administrator view the site while maintenance mode is on",
      duration: "Up to 15 minutes",
    },
    clarityId: {
      purpose: "Store the Microsoft Clarity user ID and preferences to group visits from the same user — loaded only when you click \"Accept all\"",
      duration: "Up to 1 year",
    },
    claritySession: {
      purpose: "Connect multiple page views in one visit into a single Microsoft Clarity session — loaded only when you click \"Accept all\"",
      duration: "Up to 1 day",
    },
    theme: {
      purpose: "Remember the light/dark/system theme you chose",
      duration: "Until you clear your browser data",
    },
    cookieConsent: {
      purpose: "Remember whether you have answered the cookie banner",
      duration: "Until you clear your browser data",
    },
    mourningNotice: {
      purpose: "Remember that you chose not to see the memorial notice again that day",
      duration: "Until the end of that day in your local time",
    },
    heroCard: {
      purpose: "Remember that you dismissed the home-page announcement card that day",
      duration: "Until the end of that day in your local time",
    },
    adminSidebar: {
      purpose: "Store the open/closed state of the admin sidebar",
      duration: "Until you clear your browser data",
    },
  } satisfies Record<CookiePolicyItemId, { readonly purpose: string; readonly duration: string }>,

  notUsedTitle: "Cookies we do not use",
  notUsedBody:
    "We do not use Google Analytics, advertising or remarketing cookies, or third-party cookies that track you across sites. Microsoft Clarity is used only when you click \"Accept all\" and is configured not to share data with Microsoft Ads (ad_Storage = denied). Aggregate public page-view and click counts are first-party daily totals that do not record full URLs or build visitor profiles.",

  thirdPartyTitle: "Service providers and third parties",
  thirdPartyBody:
    "The site is hosted on Vercel and uses a Neon database (Singapore), which may keep technical logs such as IP address and time for security and operation. We do not send localStorage data to third parties.",
  thirdPartyYouTube:
    "When you press play on a YouTube video on the recipes page, your browser connects to YouTube (youtube-nocookie), which may set cookies or collect data under Google's policies. Nothing is sent to YouTube before you press play.",
  thirdPartyMaps:
    "The /contact page embeds Google Maps for Factory 1 (Om Yai) and Factory 2 (Rai Khing). When you open that page, your browser connects directly to Google, which may set cookies or collect data under Google's policies.",
  thirdPartyYouTubeLink: "Google privacy policy",
  thirdPartyClarity:
    "When you click \"Accept all\", the site loads Microsoft Clarity (Microsoft Corporation), which records mouse movement, clicks, scrolling and page structure to produce heatmaps and session replays for improving the user experience. We do not share data with Microsoft Ads and do not use it for advertising. Data is processed on Microsoft servers (United States) under Clarity's retention periods (recordings about 30 days; heatmaps/summary data up to 9 months). Input fields are masked by default.",
  thirdPartyClarityLink: "Microsoft privacy statement",

  choicesTitle: "Your choices",
  choicesBody:
    "The cookie banner appears on your first visit (after closing the memorial notice, if one is shown). You can choose:",
  choicesAll: "Accept all — enable Microsoft Clarity (usage analytics) and record your answer",
  choicesEssential: "Essential only — do not load Microsoft Clarity and record your answer",
  choicesSame:
    "If you choose \"Essential only\", the site will not load the Microsoft Clarity script or its cookies. Both choices still receive the same first-party aggregate page-view and click statistics, and neither is used for marketing.",
  choicesChange: "You can change your mind at any time by using the button below to clear your previous answer; the cookie banner will then appear again.",
  consentButton: "Change cookie settings",
  consentStatus: "Your previous answer was cleared — the cookie banner will appear at the bottom of the screen.",
  choicesBrowser:
    "You can also delete or block cookies and localStorage in your browser settings. If storage is blocked, the site still works, but it cannot remember your preferences and the cookie banner may appear again.",

  noConsentTitle: "What happens if you do not consent",
  noConsentBody:
    "You can still use the site normally. If you choose \"Essential only\" or do not consent, the Microsoft Clarity script is never loaded. Administrator session cookies do not apply to general visitors. If localStorage is blocked, we cannot remember your preferences and the cookie banner may appear again.",

  privacyTitle: "More information",
  privacyBody:
    "This cookie policy covers cookies and browser storage only. Personal data, retention periods, and your rights are described in the privacy policy.",
  privacyLink: "Open the privacy policy",

  contactTitle: "Contact us",
  contactBody:
    "If you have questions about cookies or browser settings, contact the company's data protection officer through the channels on our contact page.",
  contactLink: "Go to the contact page",

  updatedTitle: "Effective date and version",
  updatedBody: "Effective 23 December 2026 · Version 1.3 · Last updated 23 December 2026",
  backHome: "Back to home",
};
