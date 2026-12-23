/**
 * Contact page area (/contact)
 *
 * แยกจากพจนานุกรมก้อนเดียว (เดิมอยู่ lib/i18n/messages/en.ts) เพื่อให้
 * แต่ละพื้นที่มีไฟล์ของตัวเอง — ดูเพดานขนาดต่อพื้นที่ใน scripts/check-i18n.ts
 */

  /*
    The /contact page — round 17.
    The form comes from `contact/formcontact.txt`; the map is the company's own illustrated map.
    The form is live (it submits to our database — round 66) · the "sample" notice was removed in round 267.
  */
export const contactPage = {
    meta: {
      title: "Contact us",
      description:
        "Contact channels and factory locations for Thai Preserved Food Factory Co., Ltd. (Wai Wai), plus a contact form.",
    },
    eyebrow: "Contact us",
    title: "Contact us",
    intro:
      "Pick whichever channel suits you, or fill in the form and we will route it to the right department.",
    channelsTitle: "Contact channels",
    phoneLabel: "Phone",
    addressLabel: "Address",
    plant1: "Factory 1 (Om Yai)",
    plant1Address: "42/1 Moo 2, Phetkasem Road, Om Yai, Sam Phran, Nakhon Pathom 73160, Thailand",
    plant2: "Factory 2 (Rai Khing)",
    plant2Address: "3 Moo 14, Rai Khing, Sam Phran, Nakhon Pathom, Thailand",
    plant1MapTitle: "Factory 1 map (Om Yai)",
    plant2MapTitle: "Factory 2 map (Rai Khing)",
    mapTitle: "Factory location map",
    mapCaption:
      "A map showing Factory 1 (Om Yai) and Factory 2 (Rai Khing), with the routes and nearby landmarks.",
    mapAlt:
      "Illustrated map showing the locations of both Wai Wai factories in Sam Phran district, Nakhon Pathom, with Phetkasem Road and the surrounding landmarks",
    formTitle: "Contact form",
    formIntro: "Fill in the details below and we will send your message to the right department.",
    requiredNote: "* indicates a required question",
    topicLabel: "What is this about?",
    topicPlaceholder: "— Choose a topic —",
    nameLabel: "Name",
    namePlaceholder: "Full name",
    emailLabel: "E-mail",
    emailPlaceholder: "name@example.com",
    phoneFieldLabel: "Contact number",
    phonePlaceholder: "08X-XXX-XXXX",
    subjectLabel: "Subject",
    subjectPlaceholder: "Briefly summarise your enquiry",
    detailsLabel: "Details",
    detailsPlaceholder: "Tell us more",
    fileLabel: "Attachment (optional)",
    fileHint: "Images/files up to 5MB — JPG, PNG, PDF · up to 3 files",
    formFileError: "Unsupported file type, larger than 5 MB, or more than 3 files — JPG, PNG or PDF only",
    formSubmitting: "Sending…",
    formSent: "We have received your message — our team will get back to you soon.",
    formNotificationFailed: "Your message was saved, but we could not confirm the email notification — please contact the company directly.",
    formInvalid: "Some required details are missing or invalid — please check again.",
    formRateLimited: "Too many submissions — please wait a moment and try again.",
    formUnavailable: "The message system is temporarily unavailable — please try again or call us.",
    formConsentRequired: "Please tick the consent box before sending.",
    submit: "Send message",
    consent:
      "I consent to Wai Wai storing and using this information to reply, in line with the privacy policy.",
    note: "Messages sent through this form are stored in our system and used only to reply · you can ask us to delete them at any time.",
    topics: {
      productIssue: "Product enquiry and problem report",
      orderDomestic: "Order products (in Thailand)",
      orderInternational: "Order products (international)",
      marketingSupport: "Marketing and PR support request",
      salesAndFleet: "Sales representatives and delivery fleet",
      supplierOffer: "Supplier and raw material offer",
      quickTerrace: "Quick Terrace",
    },
};
