# Ride with Friends: Play Store tak ka poora rasta

Order mat badalna. Server pehle banega, kyunki app ke andar server ka address build ke time jaata hai.

## 0. Kharcha
| Cheez | Paisa |
|---|---|
| GitHub (code + APK build) | Free (monthly build minutes ki limit hai) |
| Render (online server) | Free plan |
| Google Play developer account | **US$25, ek baar**. Ye Google leta hai, iske bina Play Store nahi |

Play account ke liye umar 18+ honi chahiye. Google sarkari ID aur apne naam ka card maang sakta hai (prepaid card nahi chalta).
Sirf phone me khelna/APK doston ko bhejna ho to step 5 tak kaafi hai, koi paisa nahi.

## 1. Email daalo
`privacy.html` me `CONTACT_EMAIL_HERE` ki jagah apna email likho. Ye email public dikhega.

## 2. Code GitHub par daalo
1. github.com par account banao, aur **GitHub Desktop** install karo.
2. Zip ko extract karo.
3. GitHub Desktop: File → Add local repository → `india-riders` folder → "create a repository" → Create.
4. **Publish repository** (Private rakh sakte ho). Branch ka naam `main` hona chahiye.

Signing key wali files (`PRIVATE-signing-key.txt`, `upload.jks`) is folder me **kabhi mat daalna**.

## 3. Online server (alag sheher wale dost ke liye)
1. render.com par GitHub se login karo.
2. New → **Blueprint** → apna repository chuno → Apply. (`render.yaml` sab setting khud karta hai.)
3. Deploy ke baad address milega, jaise `ride-with-friends.onrender.com`.
4. Browser me `https://TUMHARA-ADDRESS/` kholo (game dikhna chahiye) aur `https://TUMHARA-ADDRESS/privacy` kholo (privacy page).

Free server 15 minute khali rahe to so jata hai. Pehla connect lagbhag 1 minute le sakta hai.

## 4. GitHub me 3 cheeze bharo
Repository → Settings → Secrets and variables → Actions

- **Variables** tab → New: `GAME_SERVER` = sirf address, jaise `ride-with-friends.onrender.com`
- **Secrets** tab → New: `KEYSTORE_BASE64` = key file se copy karo
- **Secrets** tab → New: `KEYSTORE_PASSWORD` = key file se copy karo

## 5. APK banao
1. Repository → **Actions** → "Android build" → **Run workflow**.
2. Hara tick aane par us run ko kholo, neeche **Artifacts**:
   - `RideWithFriends-APK` → phone me install karke test karo ("unknown apps" allow karna padega)
   - `RideWithFriends-PlayStore-AAB` → Play Store par yahi file jaati hai
3. Lal cross aaye to error ka screenshot mujhe bhej do.

**Test zaroor karo:** do phone, ek Wi-Fi par aur ek mobile data par. Ek "Create private room", dusra code daal ke "Join room".

## 6. Play Console
1. play.google.com/console → account banao (US$25) → ID verify → Play Console mobile app se Android device verify.
2. Create app → Name **Ride with Friends** → Game → Free.
3. Privacy policy URL: `https://TUMHARA-ADDRESS/privacy`
4. Store graphics `store/` folder me hain: `icon-512.png`, `feature-1024x500.png`, 4 screenshots.

**Short description**
> Doston ke saath private room me bike road trip: dhaba, camping, pahad aur jheel.

**Full description**
> Ride with Friends ek 3D Indian road-trip game hai.
> • Gujarat se Ladakh tak ka highway: Rajasthan, pahadi border pass, Manali, Kashmir
> • Bike aur car, petrol pump, dhaba, tent aur campfire
> • Pahadon me kachche raaste
> • Private room code se 6 players tak, alag sheher se bhi
> • Quick messages, map par dost kahan hain
> Made by Team Ashhk. Powered by Alishhk.

**Data safety form** (game jo karta hai uske hisaab se; bharne se pehle khud padh lo)
- Data collect hota hai: Yes, sirf multiplayer me
- Personal info → Name (player name), App activity / messages (ready-made quick messages aur game position)
- Third party ko share: No. Ads: No. Account: No
- Processed ephemerally: Yes. Encrypted in transit: Yes (`onrender.com` https/wss use karta hai)
- Hosting company IP wale normal logs rakh sakti hai. Privacy page me ye likha hai.

**Content rating:** sach bharo. Violence/blood nahi (sirf bike slip). "Users can interact": Yes (private room, player naam, ready-made messages).
**Target audience:** 13+ chuno. Bachchon wala category chunoge to extra rules lagte hain.

Ho sakta hai review me Google player naam ko "user content" maan ke report/block option maange. Aisa mail aaye to mujhe bhej do.

## 7. Testing wali shart (naye personal account)
Public release se pehle **Closed testing** me kam se kam **12 testers**, lagatar **14 din** opted-in rehne chahiye.
1. Testing → Closed testing → track banao → AAB upload karo.
2. 12+ doston ke Gmail add karo, opt-in link bhejo.
3. 14 din baad "Apply for production access" → phir Production release.

Approval Google ka faisla hai, guarantee koi nahi de sakta.

## Agla update kaise
Naya code GitHub Desktop se push karo → Actions naya AAB banayega (version number khud badhta hai) → Play Console me upload.
Signing key aur password sambhal ke rakho (2 jagah backup).
