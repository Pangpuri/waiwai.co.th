import type { footerPages as thFooterPages } from "@/lib/i18n/messages/areas/th/footerPages";

/**
 * Dictionary area: footer-only pages (round 428) — Awards · FAQ · PR & Campaigns
 */
export const footerPages: typeof thFooterPages = {
  awards: {
    meta: {
      title: "Awards & Recognition — Thai Preserved Food Factory Co., Ltd.",
      description: "Awards and certificates received by Thai Preserved Food Factory Co., Ltd., with information on the company's quality certifications.",
    },
    breadcrumb: "Awards & Recognition",
    eyebrow: "Awards & certificates",
    title: "Awards and recognition",
    intro: "Awards and certificates received by the company from various organisations, based on the company's own history.",
    awardsHeading: "Awards received",
    certificatesHeading: "Quality certifications",
  },
  faq: {
    meta: {
      title: "Frequently asked questions — Careers and contacting Wai Wai",
      description: "Answers to common questions about applying for jobs, submitting an application, and contacting or reporting issues through the Wai Wai website.",
    },
    breadcrumb: "FAQ",
    eyebrow: "Help",
    title: "Frequently asked questions",
    intro: "Answers about job applications and contacting or reporting issues through the Wai Wai website.",
    careersHeading: "Careers",
    careersBody: "How to apply, open positions and contacting Human Resources.",
    careersItems: {
      howToApply: {
        question: "How can I apply for a job at Wai Wai?",
        answer:
          "Apply online on the “Work with Wai Wai” page (/careers): choose the position you are interested in, enter your name, email and phone number, and optionally attach your resume or supporting documents.",
      },
      attachments: {
        question: "What file types can I attach?",
        answer: "PDF, DOC, DOCX, TXT, JPG and PNG · up to 5 MB per file · up to 3 files.",
      },
      afterSubmit: {
        question: "What happens after I submit my application?",
        answer: "The system records your application and notifies Human Resources (hrd@waiwai.co.th). HR will contact you if your qualifications match.",
      },
      hrContact: {
        question: "How can I contact Human Resources?",
        answer: "Email hrd@waiwai.co.th\nPhone 02-811-5101-5 ext. 313\nMobile 085-2928282",
      },
    },
    contactHeading: "Contact and reporting",
    contactBody: "Contact channels and the topics available through the website.",
    contactItems: {
      channels: {
        question: "How can I contact the company?",
        answer: "Send a message through the form on the “Contact us” page (/contact) or call 02-811-5101-6 / 02-811-6210-6.",
      },
      topics: {
        question: "What topics can I choose on the Contact page?",
        answer:
          "• Product enquiry and problem report\n• Order products (in Thailand)\n• Order products (international)\n• Marketing and PR support request\n• Sales representatives and delivery fleet\n• Supplier and raw material offer\n• Quick Terrace",
      },
      productIssue: {
        question: "How do I report a product issue?",
        answer:
          "Choose “Product enquiry and problem report” as the topic, then provide your name, email, phone number, subject and details, and attach photos if available.",
      },
      attachments: {
        question: "What attachments can I send through the contact form?",
        answer: "JPG, PNG and PDF · up to 5 MB per file · up to 3 files.",
      },
      privacy: {
        question: "How is the information I submit used?",
        answer: "It is stored in the company's system and used only to contact you back. You can request deletion at any time, in line with the privacy policy.",
      },
    },
    channelsHeading: "Related pages",
    channels: {
      careers: {
        title: "Work with Wai Wai",
        body: "See open positions and apply online.",
      },
      contact: {
        title: "Contact us",
        body: "Send a message, report an issue or ask a question.",
      },
    },
    note: "If you cannot find the answer you need, please contact the company directly through the “Contact us” page.",
  },
  pr: {
    meta: {
      title: "PR & Campaigns — Wai Wai news and campaigns",
      description: "Wai Wai press releases, campaigns and new products, including Waiwai WOW.",
    },
    breadcrumb: "PR & Campaigns",
    eyebrow: "PR & Campaigns",
    title: "PR & Campaigns",
    intro: "Wai Wai news, campaigns and latest announcements.",
    newsHeading: "Latest press releases & news",
    newsBody: "The latest news and activities from the company news database.",
    newsCta: "View all news",
    wowHeading: "Waiwai WOW",
    wowBody: "Premium noodles from Waiwai WOW — see product details on the products page.",
    productsCta: "View all products",
    contactHeading: "Contact the company",
    contactBody: "For media enquiries, public relations or further information.",
    contactCta: "Go to Contact us",
  },
};
