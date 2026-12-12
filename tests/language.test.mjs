import assert from "node:assert/strict";
import test from "node:test";
import { copy, parseLanguage } from "../lib/i18n.ts";
import { notice } from "../lib/notices.ts";

test("English is the default and unsupported preferences do not become locale codes", () => {
  assert.equal(parseLanguage(), "en");
  assert.equal(parseLanguage("th"), "th");
  assert.equal(parseLanguage("en"), "en");
  assert.equal(parseLanguage("fr"), "en");
});

test("English UI has matching sections and count labels", () => {
  assert.deepEqual(Object.keys(copy.en), Object.keys(copy.th));
  assert.equal(copy.en.steps.length, 4);
  assert.equal(Object.keys(copy.en.fields).length, 7);
  assert.doesNotMatch(JSON.stringify(copy.en), /[ก-๙]/);
  assert.equal(copy.en.threads(1), "1 discussion");
  assert.equal(copy.en.threads(0), "0 discussions");
});

test("stored research activity changes language without changing arbitrary content", () => {
  const saved = "example.org · พบ 2 หน้าเพิ่มเติมและ 3 กระทู้";
  assert.equal(notice(saved, "th"), saved);
  assert.equal(notice(saved, "en"), "example.org · Additional pages: 2 · Discussions: 3");
  for (const lang of ["th", "en"]) {
    for (const internal of ["OpenRouter ไม่พร้อมใช้งาน (429)", "Exa ตอบกลับด้วยรหัส 500", "เครดิต Exa ไม่เพียงพอ", "โมเดลตอบไม่ครบ จึงไม่แสดงข้อสรุป"]) {
      assert.doesNotMatch(notice(internal, lang), /Exa|OpenRouter|โมเดล|model|\d{3}/);
    }
  }
  assert.equal(notice("กรุณาใส่เว็บไซต์ของคุณ", "en"), "Enter your website.");
  assert.equal(notice("ข้อความจากเจ้าของ", "en"), "ข้อความจากเจ้าของ");
});
