import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { buildBoard, buildPostingBoard, filterCards } from "@/features/careers/board";
import { CAREERS_CONTACT } from "@/features/careers/contact";
import {
  JOBS,
  countPositions,
  departmentsInUse,
  jobsInDepartment,
  totalOpenings,
} from "@/features/careers/jobs";
import { isJobPostedThisMonth, jobDepartment, jobPositionLabel, jobTitle } from "@/lib/careers/model";
import { en } from "@/lib/i18n/messages/en";
import { th } from "@/lib/i18n/messages/th";

test("JOBS: id ไม่ซ้ำ · จำนวนอัตราเป็นจำนวนเต็มบวก · ฝ่ายที่สังกัดมีในพจนานุกรม", () => {
  const ids = JOBS.map((job) => job.id);
  assert.equal(new Set(ids).size, ids.length, "มี id ซ้ำ");

  const departments = new Set(Object.keys(th.careersPage.departments));

  for (const job of JOBS) {
    assert.ok(Number.isInteger(job.openings) && job.openings > 0, `${job.id}: จำนวนอัตราไม่ถูกต้อง`);
    assert.ok(departments.has(job.department), `${job.id}: ไม่รู้จักฝ่าย ${job.department}`);
  }
});

test("ยอดรวมตามประกาศต้นฉบับ: 20 ตำแหน่ง · 59 อัตรา · 11 ฝ่าย", () => {
  // ค่าอ้างอิงจากไฟล์ Work with Wai Wai.txt (นับด้วยมือแล้ว 2 รอบ)
  // ถ้าฝ่ายบุคคลแก้ประกาศ ต้องแก้ตัวเลขนี้พร้อมกันโดยตั้งใจ
  assert.equal(countPositions(), 20);
  assert.equal(totalOpenings(), 59);
  assert.equal(departmentsInUse().length, 11);

  // ยอดรวม = ผลบวกของทุกฝ่าย (กันการนับตกหล่น)
  const sumByDepartment = departmentsInUse().reduce(
    (sum, department) => sum + jobsInDepartment(department).reduce((s, job) => s + job.openings, 0),
    0,
  );
  assert.equal(sumByDepartment, totalOpenings());
});

test("พจนานุกรม careersPage: ทุกตำแหน่งต้องมีข้อความครบทั้งสองภาษา", () => {
  for (const [locale, messages] of [
    ["th", th],
    ["en", en],
  ] as const) {
    const m = messages.careersPage;
    const genderKeys = new Set(Object.keys(m.genders));

    for (const job of JOBS) {
      const copy = m.jobs[job.id];

      assert.ok(copy.title.trim().length > 0, `${locale}: ${job.id} ไม่มีชื่อตำแหน่ง`);
      assert.ok(copy.age.trim().length > 0, `${locale}: ${job.id} ไม่มีอายุ`);
      assert.ok(copy.qualifications.trim().length > 0, `${locale}: ${job.id} ไม่มีคุณสมบัติ`);
      assert.ok(genderKeys.has(copy.gender), `${locale}: ${job.id} เพศไม่ถูกต้อง`);
      assert.ok(
        copy.experience === null || copy.experience.trim().length > 0,
        `${locale}: ${job.id} ประสบการณ์ว่าง (ควรเป็น null ถ้าไม่ระบุ)`,
      );
    }

    for (const [name, value] of [
      ["meta.title", m.meta.title],
      ["meta.description", m.meta.description],
      ["eyebrow", m.eyebrow],
      ["title", m.title],
      ["intro", m.intro],
      ["boardTitle", m.boardTitle],
      ["boardIntro", m.boardIntro],
      ["fields.department", m.fields.department],
      ["fields.gender", m.fields.gender],
      ["fields.openings", m.fields.openings],
      ["fields.age", m.fields.age],
      ["fields.qualifications", m.fields.qualifications],
      ["fields.experience", m.fields.experience],
      ["fields.postedAt", m.fields.postedAt],
      ["filterGroup", m.filterGroup],
      ["filterAll", m.filterAll],
      ["positionUnit", m.positionUnit],
      ["openingsUnit", m.openingsUnit],
      ["empty", m.empty],
      ["notSpecified", m.notSpecified],
      ["applyTitle", m.applyTitle],
      ["applyIntro", m.applyIntro],
      ["companyName", m.companyName],
      ["address", m.address],
      ["contactPerson", m.contactPerson],
      ["aboutLink", m.aboutLink],
      ["note", m.note],
    ] as const) {
      assert.ok(value.trim().length > 0, `${locale}: careersPage.${name} ว่าง`);
    }
  }
});

test("ประสบการณ์: ต้นฉบับใช้ '-' เมื่อไม่ระบุ → ต้องแสดงคำจากพจนานุกรม ไม่ใช่ช่องว่าง", () => {
  const unset = JOBS.filter((job) => th.careersPage.jobs[job.id].experience === null);
  assert.ok(unset.length > 0, "ควรมีตำแหน่งที่ไม่ระบุประสบการณ์");

  for (const [locale, messages] of [
    ["th", th],
    ["en", en],
  ] as const) {
    const cards = buildBoard(messages).cards;

    for (const job of unset) {
      const card = cards.find((item) => item.id === job.id);
      assert.ok(card, `${locale}: ไม่พบการ์ด ${job.id}`);
      assert.equal(card.experienceLabel, messages.careersPage.notSpecified);
    }
  }
});

test("buildBoard: การ์ดครบทุกตำแหน่ง · ตัวกรอง 'ทั้งหมด' มาก่อนและนับถูก", () => {
  for (const [locale, messages] of [
    ["th", th],
    ["en", en],
  ] as const) {
    const board = buildBoard(messages);

    assert.equal(board.cards.length, JOBS.length, `${locale}: การ์ดไม่ครบ`);

    const first = board.filters[0];
    assert.ok(first, `${locale}: ไม่มีตัวกรอง`);
    assert.equal(first.id, "all");
    assert.equal(first.count, JOBS.length);

    // ตัวกรองทุกฝ่ายต้องมีจำนวน > 0 และผลรวมเท่ากับจำนวนตำแหน่งทั้งหมด
    const departments = board.filters.filter((filter) => filter.id !== "all");
    assert.equal(departments.length, departmentsInUse().length);

    for (const filter of departments) {
      assert.ok(filter.count > 0, `${locale}: ฝ่าย ${filter.id} มี 0 ตำแหน่ง`);
      assert.ok(filter.label.trim().length > 0, `${locale}: ฝ่าย ${filter.id} ไม่มีชื่อ`);
    }

    assert.equal(
      departments.reduce((sum, filter) => sum + filter.count, 0),
      JOBS.length,
    );
  }
});

test("filterCards ตรงกับ jobsInDepartment และ 'all' คืนทุกใบ", () => {
  const cards = buildBoard(th).cards;

  assert.equal(filterCards(cards, "all").length, cards.length);

  for (const department of departmentsInUse()) {
    assert.equal(
      filterCards(cards, department).length,
      jobsInDepartment(department).length,
      `ฝ่าย ${department}: จำนวนการ์ดกับข้อมูลไม่ตรงกัน`,
    );
    assert.ok(
      filterCards(cards, department).every((card) => card.departmentId === department),
      `ฝ่าย ${department}: มีการ์ดของฝ่ายอื่นหลุดมา`,
    );
  }
});

test("ป้ายใหม่: นับเดือนตามเวลาไทยและซ่อนทันทีเมื่อเริ่มเดือนถัดไป", () => {
  const postedAt = "2026-10-31T17:00:00.000Z";
  assert.equal(isJobPostedThisMonth(postedAt, new Date("2026-11-30T16:59:59.000Z")), true);
  assert.equal(isJobPostedThisMonth(postedAt, new Date("2026-11-30T17:00:00.000Z")), false);
  assert.equal(isJobPostedThisMonth("2025-11-15T00:00:00.000Z", new Date("2026-11-15T00:00:00.000Z")), false);
  assert.equal(isJobPostedThisMonth(null, new Date("2026-11-15T00:00:00.000Z")), false);
  assert.equal(isJobPostedThisMonth("not-a-date", new Date("2026-11-15T00:00:00.000Z")), false);
});

test("กระดานประกาศงาน: ป้ายใหม่คิดจากวันที่เผยแพร่ (ไม่ใช้วันแก้ไข) และมีข้อความครบสองภาษา", () => {
  const postedPosting = {
    id: "job-new",
    titleTh: "ตำแหน่งใหม่",
    titleEn: "New position",
    departmentTh: "ฝ่ายทดสอบ",
    departmentEn: "Test department",
    openings: 1,
    gender: "",
    ageTh: "",
    ageEn: "",
    qualificationsTh: "",
    qualificationsEn: "",
    experienceTh: "",
    experienceEn: "",
    postedAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    sortOrder: 1,
  } as const;
  const now = new Date("2026-11-16T00:00:00.000Z");
  const thai = buildPostingBoard([postedPosting], th, "th", now);
  const english = buildPostingBoard([postedPosting], en, "en", now);

  assert.equal(thai.cards[0]?.isNewThisMonth, true, "วันที่เผยแพร่เดือนนี้ = ใหม่ แม้วันแก้ไขเป็นปีก่อน");
  assert.equal(english.cards[0]?.isNewThisMonth, true);
  assert.equal(thai.labels.newBadge, "ใหม่");
  assert.equal(english.labels.newBadge, "NEW");
  assert.equal(buildBoard(th).cards.every((card) => !card.isNewThisMonth), true);

  /* แก้ไขประกาศเก่าเดือนนี้แต่เผยแพร่เมื่อเดือนก่อน = ต้องไม่ติดป้ายใหม่ */
  const editedOld = {
    ...postedPosting,
    id: "job-old",
    postedAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-11-10T00:00:00.000Z",
  } as const;
  assert.equal(buildPostingBoard([editedOld], th, "th", now).cards[0]?.isNewThisMonth, false);
});

test("กระดานประกาศงาน: แสดงแผนก/ฝ่ายและอัตราครบทั้งสองภาษา (ป้ายอัตราใช้คำว่า 'อัตรา' ไม่ใช่ 'จำนวน')", () => {
  const posting = {
    id: "job-dept",
    titleTh: "พนักงานขาย",
    titleEn: "Sales officer",
    departmentTh: "ฝ่ายขายกรุงเทพ",
    departmentEn: "Bangkok sales",
    openings: 3,
    gender: "any",
    ageTh: "20 ปีขึ้นไป",
    ageEn: "20 and over",
    qualificationsTh: "ป.ตรี",
    qualificationsEn: "Bachelor's degree",
    experienceTh: "1 ปี",
    experienceEn: "1 year",
    postedAt: null,
    updatedAt: null,
    sortOrder: 1,
  } as const;

  const thai = buildPostingBoard([posting], th, "th");
  const english = buildPostingBoard([posting], en, "en");

  assert.equal(thai.cards[0]?.departmentLabel, "ฝ่ายขายกรุงเทพ");
  assert.equal(thai.cards[0]?.openings, 3);
  assert.equal(english.cards[0]?.departmentLabel, "Bangkok sales");
  assert.equal(english.cards[0]?.openings, 3);

  assert.equal(thai.labels.fieldDepartment, "แผนก/ฝ่าย");
  assert.equal(thai.labels.fieldOpenings, "อัตรา");
  assert.equal(english.labels.fieldDepartment, "Department");
  assert.equal(english.labels.fieldOpenings, "Openings");
  assert.ok(!thai.labels.fieldOpenings.includes("จำนวน"), "ป้ายหน้าบ้านต้องใช้คำว่า 'อัตรา' (คำสั่งเจ้าของ 2026-12-25)");

  /* ทางถอยในโค้ด (ไม่มี DB) ต้องมีข้อมูลฝ่าย/อัตราครบเหมือนกัน */
  const fallback = buildBoard(th);
  assert.ok(fallback.cards.every((card) => card.departmentLabel.trim() !== ""), "การ์ดตั้งต้นต้องมีชื่อฝ่าย");
  assert.ok(fallback.cards.every((card) => card.openings > 0), "การ์ดตั้งต้นต้องมีจำนวนอัตรา");
  assert.equal(fallback.labels.fieldDepartment, "แผนก/ฝ่าย");
  assert.equal(fallback.labels.fieldOpenings, "อัตรา");
});

test("JobBoard: เรนเดอร์แผนก/ฝ่าย + อัตรา (ไม่ซ่อนสองฟิลด์นี้อีก)", () => {
  const source = readFileSync("features/careers/ui/job-board.tsx", "utf8");
  assert.ok(source.includes("labels.fieldDepartment"), "การ์ดต้องมีป้ายแผนก/ฝ่าย");
  assert.ok(source.includes("card.departmentLabel"), "การ์ดต้องแสดงชื่อฝ่ายของประกาศ");
  assert.ok(source.includes("labels.fieldOpenings"), "การ์ดต้องมีป้ายอัตรา");
  assert.ok(source.includes("card.openings"), "การ์ดต้องแสดงจำนวนอัตรา");
  assert.ok(source.includes("labels.fieldPostedAt"), "การ์ดต้องยังแสดงวันที่ประกาศ");
});

test("ข้อมูลติดต่อ: อีเมล/เบอร์โทรต้องใช้ได้จริง (มี @ และขึ้นต้นด้วย +66 สำหรับ tel:)", () => {
  assert.ok(CAREERS_CONTACT.email.includes("@"), "อีเมลไม่ถูกต้อง");
  assert.ok(CAREERS_CONTACT.phone.tel.startsWith("+66"), "tel: ต้องเป็นรูปแบบสากล");
  assert.ok(CAREERS_CONTACT.mobile.tel.startsWith("+66"), "tel: ต้องเป็นรูปแบบสากล");
  assert.ok(CAREERS_CONTACT.phone.ext.trim().length > 0, "ไม่มีเบอร์ต่อ");
});

test("jobPositionLabel: ตัวเลือกสมัครงานแสดง 'ตำแหน่ง (ฝ่าย)' และไม่ใส่ () เมื่อไม่มีฝ่าย", () => {
  assert.equal(jobPositionLabel("เจ้าหน้าที่ทั่วไป", "บัญชีลูกหนี้"), "เจ้าหน้าที่ทั่วไป (บัญชีลูกหนี้)");
  assert.equal(jobPositionLabel("  เจ้าหน้าที่ทั่วไป  ", "  ฝ่ายผลิต  "), "เจ้าหน้าที่ทั่วไป (ฝ่ายผลิต)");
  assert.equal(jobPositionLabel("เจ้าหน้าที่ทั่วไป", ""), "เจ้าหน้าที่ทั่วไป");
  assert.equal(jobPositionLabel("เจ้าหน้าที่ทั่วไป", "   "), "เจ้าหน้าที่ทั่วไป");
  assert.equal(jobPositionLabel("", "ฝ่ายผลิต"), "ฝ่ายผลิต");
  assert.equal(jobPositionLabel("", ""), "");
});

test("ปุ่ม 'สมัครตำแหน่งนี้' ต้องเลือก option ให้ตรงกับค่า 'ตำแหน่ง (ฝ่าย)' ของฟอร์ม", () => {
  /* บั๊กรอบ 440: ปุ่มตั้งค่า card.title อย่างเดียว แต่ option ใช้ "ตำแหน่ง (ฝ่าย)" ⇒ เลือกไม่ติด */
  const source = readFileSync("features/careers/ui/job-board.tsx", "utf8");
  assert.ok(
    source.includes("jobPositionLabel(card.title, card.departmentLabel)"),
    "ปุ่มสมัครตำแหน่งนี้ต้องประกอบค่าแบบเดียวกับตัวเลือกในฟอร์ม",
  );
  assert.ok(!source.includes("position.value = card.title"), "ห้ามตั้งค่าเป็นชื่อตำแหน่งเดี่ยว (ไม่ตรงกับ option)");

  const base = {
    titleTh: "เจ้าหน้าที่ทั่วไป",
    titleEn: "General officer",
    departmentTh: "",
    departmentEn: "",
    openings: 1,
    gender: "",
    ageTh: "",
    ageEn: "",
    qualificationsTh: "",
    qualificationsEn: "",
    experienceTh: "",
    experienceEn: "",
    postedAt: null,
    updatedAt: null,
    sortOrder: 1,
  } as const;
  const postings = [
    { ...base, id: "job-a", departmentTh: "บัญชีลูกหนี้", departmentEn: "AR" },
    { ...base, id: "job-b", departmentTh: "บัญชีทั่วไป", departmentEn: "GL" },
  ] as const;
  const board = buildPostingBoard(postings, th, "th");

  /* ค่าที่ปุ่มจะเซ็ต (จาก card) ต้องเท่ากับค่าที่หน้า /careers ส่งเข้า option (จาก posting) */
  assert.deepEqual(
    board.cards.map((card) => jobPositionLabel(card.title, card.departmentLabel)).sort(),
    postings.map((posting) => jobPositionLabel(jobTitle(posting, "th"), jobDepartment(posting, "th"))).sort(),
  );
  assert.equal(new Set(board.cards.map((card) => jobPositionLabel(card.title, card.departmentLabel))).size, 2, "ชื่อซ้ำคนละฝ่ายต้องได้ค่าต่างกัน");
});
