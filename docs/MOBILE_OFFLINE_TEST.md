# Asli phone par offline sync test (checklist)

Ye checklist ek asli Android ya iPhone par AgriFleet OS mobile app ka offline kaam check karne ke liye
hai. Har test ke saamne ✅ (theek) ya ❌ (galat) lagao. ❌ par screenshot aur kya hua, likh lena.

**Kitna time:** lagbhag 45–60 minute.
**Kya chahiye:** Mac (local Supabase chalu), ek phone, ek hi Wi-Fi par dono, aur web app ke liye laptop browser.

---

## 0. Taiyari (setup)

| #   | Kya karna hai                                                                                            | Kya hona chahiye                                                         | ✅/❌ |
| --- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----- |
| 0.1 | Mac par: `git pull`, `pnpm install`, `pnpm db:start`, `pnpm db:reset`                                    | Sab bina error ke chale. (`db:reset` local data mita deta hai.)          |       |
| 0.2 | `pnpm web:env` phir `pnpm dev:web`, browser mein `http://localhost:3000`                                 | Login page khule                                                         |       |
| 0.3 | Web par **Owner** ka account banao, business banao, ek machine jodo: "Baler 1", unit Bale, rate ₹45      | Machine list mein "Baler 1" dikhe                                        |       |
| 0.4 | Team page se **Operator** ke liye invite link banao                                                      | Link mile                                                                |       |
| 0.5 | Mac par: `pnpm mobile:env --lan` phir `pnpm dev:mobile`                                                  | Terminal mein QR code aaye, URL mein Mac ka Wi-Fi IP ho (localhost nahi) |       |
| 0.6 | Phone par Expo Go app se QR scan karo                                                                    | App khule, login screen aaye                                             |       |
| 0.7 | Phone par Operator ka account banao (invite link wala email), phir web par invite link khol ke join karo | Phone app mein business dikhe, role Operator                             |       |

> Agar Expo Go bole ki project ka Expo SDK support nahi hai, to yahin ruk jao aur mujhe screenshot bhejo.

> **Login hamesha internet ke saath karo.** Offline mein naya login nahi hota. Ek baar login ho gaya to app offline bhi chalti hai.

---

## 1. Pehle internet ke saath (ye zaroori hai)

| #   | Kya karna hai                                                  | Kya hona chahiye                                                    | ✅/❌ |
| --- | -------------------------------------------------------------- | ------------------------------------------------------------------- | ----- |
| 1.1 | Phone par **Machines** tab kholo                               | "Baler 1" dikhe                                                     |       |
| 1.2 | **Jobs** tab kholo (isi se machines phone mein save hoti hain) | "अभी आपके लिए कोई काम नहीं" ya list; "+ काम दर्ज करें" button dikhe |       |
| 1.3 | **Diesel** aur **Maintenance** tab kholo                       | Dono khulein, "+ डीज़ल जोड़ें" aur "+ खराबी बताएँ" button dikhein   |       |

---

## 2. Bina internet ke kaam darj karna

Phone par **Airplane mode ON** karo (Wi-Fi bhi band ho jaana chahiye).

| #   | Kya karna hai                                                                                              | Kya hona chahiye                                                     | ✅/❌ |
| --- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----- |
| 2.1 | Jobs → "+ काम दर्ज करें" → machine Baler 1, किसान "Test Balwan", गाँव "Pillukhera", मात्रा 120, पूरा → सेव | Form band ho, wapas list par aao                                     |       |
| 2.2 | Jobs tab dekho                                                                                             | Peela banner: "1 एंट्री इस फ़ोन में सेव हैं, सिंक होना बाकी"         |       |
| 2.3 | Form mein rate/amount: "₹5,400" ya "मशीन रेट: ₹45" dikha tha?                                              | Haan (machine ka rate offline bhi dikhta hai)                        |       |
| 2.4 | App **poori band karo** (recent apps se hatao), phir dobara kholo (abhi bhi offline)                       | Banner abhi bhi "1 एंट्री…" dikhaye: entry gayab nahi hui            |       |
| 2.5 | Diesel → "+ डीज़ल जोड़ें" → 40 litre, ₹3600 → सेव                                                          | Diesel tab par banner "1 एंट्री…"                                    |       |
| 2.6 | Maintenance → "+ खराबी बताएँ" → "Knotter not tying" → सेव                                                  | Maintenance tab par banner "1 एंट्री…"                               |       |
| 2.7 | Ek aur kaam darj karo: किसान खाली chhod ke सेव dabao                                                       | Error dikhe ("ग्राहक चुनें या किसान का नाम लिखें"), entry save na ho |       |

---

## 3. Internet wapas aane par sync

**Airplane mode OFF** karo, Wi-Fi Mac wale network par connect hone do.

| #   | Kya karna hai                                                              | Kya hona chahiye                                                               | ✅/❌ |
| --- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----- |
| 3.1 | App ko 1 minute khula rehne do (ya list ko neeche kheencho)                | Teeno tabs ke banner gayab ho jaayein                                          |       |
| 3.2 | Jobs tab                                                                   | "Test Balwan" ka kaam list mein, status "पूरा", "120 गांठ"                     |       |
| 3.3 | Web par Owner: Jobs → "Test Balwan" kholo                                  | Amount ₹5,400; neeche "फ़ोन पर दर्ज …" waala time dikhe                        |       |
| 3.4 | Web par Owner: Diesel page                                                 | 40 L · ₹3,600 wali entry                                                       |       |
| 3.5 | Web par Owner: Machines → Baler 1                                          | Status **"मरम्मत में"** (breakdown sync hone par machine apne aap repair mein) |       |
| 3.6 | Web par Owner: Maintenance → record kholo → बदलें → Fixed, खर्च 2500 → सेव | Baler 1 wapas **"चालू"**                                                       |       |

---

## 4. Duplicate nahi banna chahiye

| #   | Kya karna hai                                                                                                         | Kya hona chahiye               | ✅/❌ |
| --- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ----- |
| 4.1 | Airplane mode ON → ek kaam darj karo: किसान "Dup Test", मात्रा 10                                                     | Banner "1 एंट्री…"             |       |
| 4.2 | Airplane mode OFF karte hi **"अभी सिंक करें"** button 5–6 baar jaldi-jaldi dabao, saath mein list bhi neeche kheencho | Banner gayab                   |       |
| 4.3 | Web par Jobs list mein "Dup Test" dhoondo                                                                             | **Sirf ek** "Dup Test" kaam ho |       |

---

## 5. Reject hui entry (gayab nahi honi chahiye)

| #   | Kya karna hai                                                              | Kya hona chahiye                                                                           | ✅/❌ |
| --- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----- |
| 5.1 | Phone: Airplane mode ON → ek kaam darj karo: किसान "Reject Test", मात्रा 5 | Banner "1 एंट्री…"                                                                         |       |
| 5.2 | Web par Owner: Team page → is Operator ko **Suspend** karo                 | Operator suspended                                                                         |       |
| 5.3 | Phone: Airplane mode OFF → "अभी सिंक करें"                                 | Laal box: "सेव नहीं हुआ: …" aur "यह एंट्री हटाएँ" link; entry chupke se gayab **nahi** hui |       |
| 5.4 | "यह एंट्री हटाएँ" dabao                                                    | Pehle poochhe "हटाएँ? यह एंट्री और कहीं सेव नहीं है।", dobara dabane par hi hate           |       |
| 5.5 | Web par Operator ko wapas **Reactivate** karo                              | Operator phir se kaam darj kar sake                                                        |       |

---

## 6. Ek phone, do log (optional)

| #   | Kya karna hai                                                                                                       | Kya hona chahiye                                                 | ✅/❌ |
| --- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ----- |
| 6.1 | Operator A: Airplane mode ON → ek kaam darj karo ("User A test") → Airplane mode OFF se **pehle** sign out mat karo | Banner "1 एंट्री…"                                               |       |
| 6.2 | Internet ON karke turant Dashboard → "लॉग आउट"; Operator B (doosra invite kiya hua) se login                        | B ko A ki pending entry **na** dikhe                             |       |
| 6.3 | B sign out, A dobara login                                                                                          | A ki entry sync ho jaaye, web par "User A test" ek hi baar dikhe |       |

---

## 7. Hindi aur chhoti screen

| #   | Kya karna hai                                       | Kya hona chahiye                                     | ✅/❌ |
| --- | --------------------------------------------------- | ---------------------------------------------------- | ----- |
| 7.1 | Dashboard par language हिंदी rakho, sab tabs ghumao | Koi English string na bache, koi text kata hua na ho |       |
| 7.2 | Phone ka font size bada karo (Settings → Display)   | Buttons dabane laayak rahein, text overlap na ho     |       |

---

## Result bhejte waqt ye likhna

- Phone ka model aur Android/iOS version:
- Kaunse test ❌ hue (number), kya hua, screenshot:
- Koi Hindi shabd jo theek nahi laga:

Ye sab mujhe bhej doge to main fix karke dobara test karwa dunga.
