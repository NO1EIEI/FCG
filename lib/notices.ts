import type { Language } from "./i18n";

// Saved runs contain Thai system messages. Translate only these notices, never evidence or user input.
const english = new Map<string, string>([
  ["โปรดอนุญาตพื้นที่เก็บข้อมูลของเว็บเพื่อเปิดรายงานในเบราว์เซอร์นี้", "Enable site storage to access reports in this browser."],
  ["กรุณาใส่เว็บไซต์ของคุณ", "Enter your website."],
  ["กรุณาอธิบายธุรกิจสั้น ๆ", "Briefly describe your business."],
  ["กรุณาใส่เว็บไซต์หรืออธิบายธุรกิจ", "Enter a website or describe your business."],
  ["เริ่มงานไม่สำเร็จ ลองอีกครั้ง", "Could not start research. Try again."],
  ["บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง", "Could not save. Try again."],
  ["เซสชันไม่ถูกต้อง", "Invalid session."],
  ["ไม่พบงานในเซสชันนี้", "Report not found in this session."],
  ["ตรวจสอบ URL สาธารณะหรือคำอธิบายธุรกิจ", "Check your public URL or business description."],
  ["เริ่มอ่านเว็บไซต์", "Reading the website."],
  ["รับข้อมูลจากเจ้าของแล้ว", "Received the owner’s description."],
  ["ระบุเว็บไซต์คู่แข่งที่ต่างจากเว็บของคุณ", "Enter a competitor website different from your own."],
  ["โปรไฟล์นี้ไม่อยู่ในขั้นยืนยัน", "This profile is no longer awaiting confirmation."],
  ["กรุณาระบุสินค้าและโจทย์ที่ต้องการตรวจสอบ", "Describe the product and what you want to check."],
  ["หน้าคำกล่าวอ้างต้องเป็นอีกหน้าหนึ่งของเว็บไซต์คู่แข่ง", "The claim must be on a different page of the competitor’s website."],
  ["ยืนยันโปรไฟล์แล้ว · ตรวจคู่แข่งที่ระบุ", "Profile confirmed · checking the selected competitor."],
  ["ยืนยันโปรไฟล์แล้ว · ค้นหาคู่แข่ง", "Profile confirmed · finding competitors."],
  ["เลือกคู่แข่งไปแล้ว", "A competitor has already been selected."],
  ["เลือกคู่แข่งแล้ว · ตรวจหลักฐานสองฝั่ง", "Competitor selected · checking evidence from both sides."],
  ["ไม่สามารถวิเคราะห์รอบนี้ซ้ำได้", "This analysis cannot be retried."],
  ["วิเคราะห์จากหลักฐานที่บันทึกไว้", "Analyzing saved evidence."],
  ["อ่านเว็บไม่ได้ กรุณาเติมข้อมูลเอง", "Could not read the website. Enter the details manually."],
  ["แยกข้อมูลเจ้าของออกจากหลักฐานเว็บ", "Owner input is separate from web evidence."],
  ["AI สรุปโปรไฟล์แล้ว โปรดตรวจสอบ", "AI profile ready for review."],
  ["กำลังคัดเว็บไซต์ที่ตรงกลุ่มลูกค้า", "Looking for sites serving similar customers."],
  ["ตรวจเว็บไซต์ คู่มือ ราคา และกระทู้", "Checking websites, documentation, prices and discussions."],
  ["อ่านคำกล่าวอ้างจากคู่แข่งแล้ว", "Read the competitor’s claim."],
  ["อ่านหน้าคำกล่าวอ้างไม่ได้", "Could not read the claim page."],
  ["กำลังตรวจข้อโต้แย้งกับหลักฐานสองฝั่ง", "Checking counterarguments against both sides."],
  ["กำลังค้นหาหลักฐานค้านเพิ่มเติม", "Looking for counterexamples."],
  ["บันทึกหลักฐานครบทั้งสองฝั่ง", "Evidence saved for both sides."],
  ["ตรวจคำอ้างอิงและบันทึกรายงานแล้ว", "Citations checked and report saved."],
  ["แปลผลเป็นภาษาอังกฤษแล้ว", "Report translated into English."],
  ["แปลผลเป็นภาษาไทยแล้ว", "Report translated into Thai."],
  ["ตรวจฉบับแก้ไขก่อนยืนยัน", "Review your revised profile before confirming."],
  ["ถึงขีดจำกัดการค้นหาของรายงานนี้", "This report has reached its search limit."],
  ["งานบางส่วนไม่สำเร็จ เก็บข้อมูลที่ได้ไว้แล้ว", "Some steps failed. Available evidence was saved."],
  ["กรอกข้อมูลที่ขาดก่อนยืนยัน", "Fill in missing details before confirming."],
  ["ยังไม่มีข้อความจากทั้งสองฝั่งเพียงพอสำหรับการเปรียบเทียบ", "Not enough evidence from both sides to compare."],
  ["ตรวจสอบข้อความอ้างอิงจากทั้งสองฝั่งไม่ได้ จึงไม่แสดงข้อสรุป", "Could not verify citations from both sides. No conclusion is shown."],
  ["ยืนยันข้อความอ้างอิงได้เพียงฝั่งเดียว จึงยังไม่สรุปเปรียบเทียบ", "Quotes were verified for one side only, so no comparison is drawn yet."],
  ["วางลิงก์หน้าเว็บของสองธุรกิจนี้ได้สูงสุด 3 ลิงก์", "Paste up to 3 pages from these two businesses."],
  ["เพิ่มลิงก์หลักฐานแล้ว · วิเคราะห์ใหม่", "Links added · analyzing again."],
  ["จำลองแนวทางจากสมมติฐานแล้ว", "Simulated options from hypotheses."],
]);

const searchDown = ["ระบบค้นหาขัดข้องชั่วคราว ลองอีกครั้ง", "Search is temporarily unavailable. Try again."] as const;
const analysisDown = ["ระบบวิเคราะห์ขัดข้องชั่วคราว แสดงหลักฐานที่เก็บได้", "Analysis is temporarily unavailable. Showing the evidence collected."] as const;
const incomplete = ["การวิเคราะห์ไม่ครบ จึงไม่แสดงข้อสรุป", "The analysis came back incomplete, so no conclusion is shown."] as const;

// Service failures are saved with the provider's name for debugging; people see only what it means for them.
const plain = new Map<string, readonly [string, string]>([
  ["ยังไม่ได้ตั้งค่าคีย์ Exa", searchDown],
  ["Exa ไม่อนุญาตให้ใช้คีย์นี้", searchDown],
  ["เครดิต Exa ไม่เพียงพอ", searchDown],
  ["Exa รับคำขอมากเกินไป กรุณาลองอีกครั้ง", searchDown],
  ["ไม่พบรายการผลลัพธ์จาก Exa", searchDown],
  ["Exa Answer สรุปไม่ได้ แสดงหลักฐานที่บันทึกไว้", analysisDown],
  ["ยังไม่ได้ตั้งค่า OpenRouter แสดงเฉพาะหลักฐานจาก Exa", analysisDown],
  ["OpenRouter ใช้เวลานานเกินกำหนด", ["การวิเคราะห์ใช้เวลานานเกินกำหนด แสดงหลักฐานที่เก็บได้", "The analysis took too long. Showing the evidence collected."]],
  ["โมเดลตอบไม่ครบ จึงไม่แสดงข้อสรุป", incomplete],
  ["ไม่ได้รับผลวิเคราะห์ที่ตรวจสอบได้จาก OpenRouter", incomplete],
  ["ถึงขีดจำกัดเดโม ลองใหม่ในอีก 3 นาที", ["ใช้งานถี่เกินไป ลองใหม่ในอีก 3 นาที", "Too many requests. Try again in 3 minutes."]],
]);

export function notice(text: string, lang: Language) {
  const service = plain.get(text) ?? (/^Exa ตอบกลับด้วยรหัส \d+$/.test(text) ? searchDown
    : /^OpenRouter ไม่พร้อมใช้งาน \(\d+\)$/.test(text) ? analysisDown : undefined);
  if (service) return service[lang === "th" ? 0 : 1];
  if (lang === "th") return text;
  const translated = english.get(text);
  if (translated) return translated;
  const added = text.match(/^อ่านลิงก์ที่เพิ่ม (\d+)\/(\d+) หน้าแล้ว$/);
  if (added) return `Read ${added[1]} of ${added[2]} added pages.`;
  const read = text.match(/^อ่าน (.+) แล้ว$/);
  if (read) return `Read ${read[1]}.`;
  const count = text.match(/^พบ (\d+) ตัวเลือก · กรุณาเลือกหนึ่งราย$/);
  if (count) return count[1] === "0" ? "No matches found. Enter a competitor manually." : `Matches: ${count[1]} · select one competitor.`;
  const result = text.match(/^(.+) · พบ (\d+) หน้าเพิ่มเติมและ (\d+) กระทู้$/);
  if (result) return `${result[1] === "เจ้าของระบุ" ? "Owner supplied" : result[1]} · Additional pages: ${result[2]} · Discussions: ${result[3]}`;
  return text;
}
