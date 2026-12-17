# Meditrap – Google Play & Apple App Store compliance guide

Prepared 17 Dec 2026 from a review of the code in `Nebula/` (Expo app) and `monster/` (Node/Mongo backend).

## 0. Fill in before publishing (search the HTML for `[`)

`[COMPANY / OWNER LEGAL NAME]`, `[REGISTERED ADDRESS]`, `[SUPPORT EMAIL]`, `[PHONE]`, `[WEBSITE]`, `[EFFECTIVE DATE]`, `[CITY, STATE]`, `[HOSTING PROVIDER]`, grievance officer name.
Also confirm the retention periods (30 days / 8 years / 12 months) and "subscriptions do not auto-renew" are true for you.

## 1. Host the pages (required – both stores need public URLs)

- `legal/privacy-policy.html`, `legal/terms-and-conditions.html`, `legal/delete-account.html`.
- Must be public HTTPS, no login, not a PDF. Easiest: serve from your backend (`express.static`) or Netlify/Vercel/GitHub Pages.
- URLs to paste: **Privacy Policy URL**, **Terms URL (Apple: in App Information / EULA)**, **Account-deletion URL (Google Play: Data safety → Data deletion)**.

## 2. Things in the app that must change before submission (will cause rejection)

1. **In-app account deletion is missing** for medical owners/stockists (only `DELETE /purchaser/:id` and `/staff/:id` exist; no `Delete account` on `profile.jsx`). Apple (5.1.1(v)) and Google both require it for apps with account creation. Add a _Delete account_ button in Profile + a backend endpoint that removes the data listed in `delete-account.html`.
2. **Add links inside the app** to Privacy Policy and Terms (login/sign-up screens and Profile), and a consent checkbox on sign-up ("I agree to the Terms and Privacy Policy"). Both stores expect this because you collect Aadhaar and licence images.
3. **API URL is `https://api.medi-trap.com`** in `app.json` and `.env.example`. Production builds must use an **HTTPS** URL (iOS blocks plain HTTP; Google's Data safety "encrypted in transit" must be Yes). Set `EXPO_PUBLIC_API_BASE_URL` in the EAS production profile.
4. **Payments – DECIDED: website only.** The app has no payment screens, prices or pay links, and login messages are neutral ("contact support"). Keep it that way: do NOT add buy buttons, prices or links to your payment website anywhere in the app or store listing/screenshots. In App Review notes say: "Subscriptions are sold to businesses on our website; the app contains no purchase flow." Also remove Razorpay from the Data Safety/Privacy answers as an in-app SDK (it is website-only).
5. **iOS permission string:** with `expo-image-picker`, add to `app.json` plugins:
   `["expo-image-picker", { "photosPermission": "Meditrap needs access to your photos so you can upload your licence, ID and profile pictures." }]`
6. **Names/bundle IDs:** Android package `com.dAnish.meditrap` has capital letters (allowed, but irreversible once published); confirm it's intended. App name is "Meditrap" but backend says "MedTrap/medtek" – keep branding consistent in store listings and policy.
7. **Demo account for reviewers:** Apple and Google need working test credentials for each role (the app is login-gated with admin verification). Provide pre-approved accounts and a note in "App Review Information".
8. Store content rating: ask **Not for children / 18+**; app category _Business_ or _Medical_ (not "Health & Fitness" – you give no medical advice). Add the in-listing disclaimer: "Meditrap is a B2B platform for licensed pharmacy businesses and does not provide medical advice or sell medicines to consumers."

## 3. Google Play – Data safety form answers

**Data collected & shared** (all encrypted in transit: Yes once HTTPS; user can request deletion: Yes; deletion URL = delete-account page).

| Data type                                           | Collected | Shared with 3rd party\*                       | Required?         | Purpose                               |
| --------------------------------------------------- | --------- | --------------------------------------------- | ----------------- | ------------------------------------- |
| Name                                                | Yes       | No                                            | Required          | Account management, App functionality |
| Email address                                       | Yes       | No                                            | Required          | Account mgmt, Communications          |
| Phone number                                        | Yes       | No (visible to other users in-app – see note) | Required          | App functionality, Account mgmt       |
| Address                                             | Yes       | No                                            | Required          | App functionality                     |
| User IDs                                            | Yes       | No                                            | Required          | Account mgmt                          |
| Other personal info (Aadhaar no., DOB, blood group) | Yes       | No                                            | Required/Optional | Fraud prevention & verification       |
| Photos                                              | Yes       | No                                            | Required          | Verification, Account mgmt            |
| Other files/docs (licence & Aadhaar images)         | Yes       | No                                            | Required          | Verification                          |
| Messages (in-app messages)                          | Yes       | No                                            | Optional          | App functionality                     |
| Purchase history / payment info (IDs & status only) | Yes       | No                                            | Required          | App functionality                     |
| App interactions / logs (event logs, IP)            | Yes       | No                                            | Required          | Security, Analytics-free diagnostics  |

\* Service providers acting on your behalf (Cloudinary, MongoDB host, Razorpay, email) are _processors_ – Google does not count that as "sharing". Razorpay collects card/UPI data itself in its checkout; declare it only if its SDK/webview runs inside your app.

**Not collected:** location, contacts, calendar, audio, video, health & fitness, web browsing, device/advertising ID.
**Other declarations:** Ads: _No_. Data not sold. Target age: 18+. Permissions: none dangerous declared (photo picker only). Complete **Sensitive-information** disclosure and the **Health apps declaration** → "App is not a health app" (verify against listing). Add the **Financial features** declaration: no loans/banking.

## 4. Apple – App Privacy ("nutrition label") answers

Data is linked to the user's identity; **not used for tracking** (so no ATT prompt needed; `NSUserTrackingUsageDescription` not required).

| Apple category | Data                                                                    | Linked to user | Tracking | Purpose                          |
| -------------- | ----------------------------------------------------------------------- | -------------- | -------- | -------------------------------- |
| Contact Info   | Name, Email, Phone, Physical Address                                    | Yes            | No       | App Functionality, Account       |
| Identifiers    | User ID                                                                 | Yes            | No       | App Functionality                |
| Sensitive Info | Aadhaar number / ID details                                             | Yes            | No       | App Functionality (verification) |
| User Content   | Photos, Other user content (documents), Customer support/messages       | Yes            | No       | App Functionality                |
| Purchases      | Purchase history (subscription status)                                  | Yes            | No       | App Functionality                |
| Financial Info | Payment info → _No_ (Razorpay-hosted); declare only if collected in-app | –              | –        | –                                |
| Diagnostics    | Crash/error logs (server-side)                                          | Yes            | No       | App Functionality                |
| Usage Data     | Event log (login, approvals)                                            | Yes            | No       | App Functionality / Security     |

Not collected: Location, Contacts, Browsing/Search history, Health & Fitness, Advertising data.
Other Apple fields: **Privacy Policy URL** (required), **Support URL** (required), Age rating 17+/4+ via questionnaire (answer _Medical/Treatment info: Infrequent/none_; no user-generated-content moderation issues → but **user chat = UGC**, so Apple 1.2 requires: report/block mechanism, ability to filter, and contact info – add a _Report_ button in chat or document that only verified B2B users can chat). Export compliance: `ITSAppUsesNonExemptEncryption=false` is already set (OK for HTTPS-only).

## 5. Legal notes (India-focused)

- Aadhaar: collecting full Aadhaar images may trigger UIDAI/Aadhaar Act restrictions for private entities. Prefer asking for **masked Aadhaar** or an alternative ID, and collect only what you truly need. Have a lawyer confirm.
- DPDP Act 2023: you are a Data Fiduciary – need a consent notice at sign-up, a grievance officer (included), and breach-notification process.
- Medicines trade: you rely on drug-licence verification; keep the "not a seller / no medical advice" disclaimers.
- These documents are strong templates from the app's actual data flows, **not legal advice** – have an Indian advocate review before publishing.
