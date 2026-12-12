# FCG: 3-minute pitch (English, with Thai translation)

**Setup:** open two tabs. Tab 1 is the live app (https://fcg-sigma.vercel.app), switched to **EN**. Tab 2 is the saved report (https://fcg-sigma.vercel.app/demo).

**Timing:** about 420 words, so speak at roughly 140 words a minute. Today's live run took 1:34 in total: 37 seconds for the profile, 9 seconds to find competitors, then about 48 seconds for evidence and the verdict. If the profile questions haven't appeared by 1:40, keep talking and show the result in tab 2.

## English script

**[0:00–0:15] The problem**

A competitor's comparison page says your product is missing something, and by the afternoon your team is redesigning pricing. Nobody checked the claim against the source. FCG checks it, in under two minutes, and shows its work.

**[0:15–0:35] What you get**

*[Tab 2: point at Summary, then Cited excerpts.]*

One screen: which claim is disputed, which difference is real, what to test cheaply, and when to stop. Every line links to a verbatim quote from the original page. If the evidence doesn't hold, FCG says "conflicting" or "uncertain". It never guesses.

**[0:35–1:25] How it's built**

*[Tab 1: click "Try Tally’s payment form example", then "Create profile". Point at the step bar.]*

Next.js on the front, Convex at the core. Each research run is one Convex document that moves through these four steps: Business, Profile, Rival, Evidence. A click runs a mutation that checks your session and the rate limit, then schedules a background action. That action calls Exa, saves the results, and Convex pushes every change to the browser. So this live progress isn't an animation. It's the database updating. No polling, no socket code.

Exa does all the reading. Contents reads pages live, with highlights focused on your question. A single company search returns competitors with their page text and a structured summary in the same call. Facts on each card are kept only if they appear word for word on the page, and only sites with valid HTTPS are suggested. Then domain-restricted searches pull each side's docs and pricing, community threads from Reddit and Hacker News, or Pantip for Thai businesses, plus one search for evidence against our own conclusion.

**[1:25–2:10] Efficient by design, verified by code**

*[When the questions appear: click "Try Fillout", then "Confirm and compare".]*

Every run has a hard budget: five searches and six page reads, counted in Convex. Evidence is stored once, so switching the advice between one-time and subscription sales, translating to English, or retrying the analysis costs zero new searches.

The model, Muse on OpenRouter at maximum reasoning with Exa Answer as a fallback, only sees stored passages. Then plain code checks its output. Every quote must be found word for word in the stored page. If one is missing, the verdict drops to "uncertain". If only one side verifies, you get a partial summary, not a fake verdict.

**[2:10–2:40] Hypothesis mode**

*[Show the orange box if this run ended partial; otherwise describe it over the result.]*

When the evidence isn't there yet, FCG switches to an orange Hypothesis mode: what-if options, each with a cheap test, a checklist of exactly which page is missing on which side, and a box to paste links and analyse again. It's clearly labelled and never shown as fact.

**[2:40–3:00] Close**

Exa finds and reads. Convex holds the state, the budget and the live updates. AI writes, and code verifies. FCG: decide from evidence, not from a competitor's marketing. Thank you.

## คำแปลภาษาไทย

**[0:00–0:15] ปัญหา**

หน้าเปรียบเทียบของคู่แข่งบอกว่าสินค้าของเราขาดอะไรบางอย่าง แล้วพอบ่ายวันนั้น ทีมก็เริ่มรื้อหน้าราคาใหม่ ทั้งที่ยังไม่มีใครตรวจคำกล่าวอ้างนั้นกับต้นฉบับเลย FCG ตรวจให้ภายในไม่ถึงสองนาที และโชว์ที่มาให้ดูทุกข้อ

**[0:15–0:35] สิ่งที่ได้**

*[แท็บ 2: ชี้ Summary แล้วชี้ Cited excerpts]*

ทุกอย่างอยู่ในหน้าจอเดียว: คำกล่าวอ้างไหนที่ขัดกับหลักฐาน ความต่างไหนที่มีอยู่จริง ควรทดลองอะไรแบบต้นทุนต่ำ และควรหยุดเมื่อไร ทุกบรรทัดลิงก์ไปยังข้อความตรงตัวจากหน้าเว็บต้นฉบับ ถ้าหลักฐานไม่พอ FCG จะบอกว่า "ขัดแย้ง" หรือ "ยังไม่แน่ชัด" ไม่มีการเดา

**[0:35–1:25] โครงสร้างของระบบ**

*[แท็บ 1: กด "Try Tally’s payment form example" แล้วกด "Create profile" จากนั้นชี้แถบขั้นตอน]*

หน้าบ้านเป็น Next.js แกนกลางคือ Convex งานวิจัยแต่ละรอบคือเอกสารหนึ่งชิ้นใน Convex ที่เดินผ่านสี่ขั้นนี้: ธุรกิจ โปรไฟล์ คู่แข่ง และหลักฐาน ทุกครั้งที่กด mutation จะตรวจเซสชันและขีดจำกัดการใช้งาน แล้วสั่งงานเบื้องหลังให้ทำต่อ งานเบื้องหลังเรียก Exa บันทึกผล แล้ว Convex ส่งทุกการเปลี่ยนแปลงไปที่เบราว์เซอร์ทันที ความคืบหน้าแบบสดที่เห็นจึงไม่ใช่แอนิเมชัน แต่คือฐานข้อมูลที่อัปเดตจริง ไม่ต้อง polling และไม่ต้องเขียนโค้ด socket เอง

Exa ทำหน้าที่อ่านทั้งหมด Contents อ่านหน้าเว็บแบบสด พร้อมไฮไลต์ที่ตรงกับคำถามของเรา การค้นหาบริษัทเพียงครั้งเดียวได้ทั้งรายชื่อคู่แข่ง ข้อความจากหน้าเว็บ และสรุปแบบมีโครงสร้างในคำขอเดียว ข้อมูลบนการ์ดจะเก็บไว้เฉพาะที่ปรากฏตรงตัวบนหน้าเว็บ และจะเสนอเฉพาะเว็บที่มี HTTPS ถูกต้อง จากนั้นค้นแบบจำกัดโดเมนเพื่อดึงคู่มือและหน้าราคาของแต่ละฝั่ง กระทู้ชุมชนจาก Reddit และ Hacker News หรือ Pantip สำหรับธุรกิจไทย และค้นอีกหนึ่งครั้งเพื่อหาหลักฐานที่ค้านข้อสรุปของเราเอง

**[1:25–2:10] ประหยัดตั้งแต่การออกแบบ และตรวจด้วยโค้ด**

*[เมื่อคำถามขึ้น: กด "Try Fillout" แล้วกด "Confirm and compare"]*

ทุกรอบมีงบที่ตายตัว: ค้นได้ห้าครั้ง อ่านหน้าเว็บได้หกหน้า นับไว้ใน Convex หลักฐานถูกเก็บเพียงครั้งเดียว การสลับคำแนะนำระหว่างขายครั้งเดียวกับสมาชิกรายเดือน การแปลเป็นภาษาอังกฤษ หรือการวิเคราะห์ซ้ำ จึงไม่ต้องค้นใหม่เลยสักครั้ง

โมเดล Muse บน OpenRouter ที่ระดับการคิดสูงสุด โดยมี Exa Answer เป็นตัวสำรอง จะเห็นเฉพาะข้อความที่เก็บไว้ แล้วโค้ดธรรมดาจะตรวจผลอีกชั้น ทุกข้อความอ้างอิงต้องหาเจอตรงตัวในหน้าที่เก็บไว้ ถ้าหายไปแม้ข้อเดียว ผลจะถูกลดเป็น "ยังไม่แน่ชัด" และถ้ายืนยันได้แค่ฝั่งเดียว จะได้สรุปบางส่วน ไม่ใช่คำตัดสินปลอม

**[2:10–2:40] โหมดสมมติฐาน**

*[ถ้ารอบนี้จบแบบสรุปบางส่วน ให้ชี้กล่องสีส้ม ถ้าได้ข้อสรุปแล้ว ให้เล่าระหว่างดูผล]*

เมื่อหลักฐานยังไม่พอ FCG จะเปลี่ยนเป็นโหมดสมมติฐานสีส้ม: ทางเลือกแบบ "ถ้า… ให้ทำ…" ที่แต่ละข้อมีการทดลองต้นทุนต่ำ เช็กลิสต์ว่ายังขาดหน้าไหนของฝั่งไหน และช่องให้วางลิงก์แล้ววิเคราะห์ซ้ำ ทั้งหมดติดป้ายชัดเจน และไม่เคยแสดงเป็นข้อเท็จจริง

**[2:40–3:00] ปิด**

Exa ค้นและอ่าน Convex เก็บสถานะ งบ และการอัปเดตแบบสด AI เขียน แล้วโค้ดตรวจ นี่คือ FCG: ตัดสินใจจากหลักฐาน ไม่ใช่จากการตลาดของคู่แข่ง ขอบคุณครับ
