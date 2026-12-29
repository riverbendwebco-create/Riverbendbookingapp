# App store checklist

**Do not submit anything until Ray or Kruz types `APPROVED FOR PRODUCTION`.** Rules checked December 28 and 29, 2026. Check the linked pages again on submission day.

## Before either store

- [ ] Finish [SANDBOX-TESTS.md](SANDBOX-TESTS.md) on real phones
- [ ] Choose the final app ID. Today's IDs end in `.staging`, and an ID can't change after release
- [ ] Production address on HTTPS, set as `EXPO_PUBLIC_API_URL`
- [ ] Lawyer-approved privacy policy at `/privacy`
- [ ] Support email or page that someone answers
- [ ] A demo shop and two demo logins for reviewers: a customer and an owner. The shop needs open times
- [ ] Production build profile in `eas.json`. It is left out on purpose for now

## Apple

- [ ] Apple Developer Program membership, as an organization if the store should show the company name
- [ ] Built with Xcode 26 or later and the iOS 26 SDK, [required since April 28, 2026](https://developer.apple.com/news/upcoming-requirements/?id=11092022a)
- [ ] Turn on Push Notifications, Sign in with Apple and Associated Domains for the app ID
- [ ] Add the Team ID and Sign in with Apple key to the server, then open `/.well-known/apple-app-site-association`
- [ ] Privacy answers: name, email, phone, device ID and booking notes. Linked to the person, used to run the app, not for tracking
- [ ] Age rating questions
- [ ] iPhone and iPad screenshots. The app supports tablets, so iPad is reviewed too
- [ ] Review notes, ready to paste:

> Rivbend books in-person appointments at local businesses, such as haircuts. Payments in the app are for those real-world services, so they use Square rather than In-App Purchase (guideline 3.1.3(e)). Business owners can sign in to manage their own calendar. The app does not sell or mention any subscription. To delete an account: Account > Delete account.

How the [review guidelines](https://developer.apple.com/app-store/review/guidelines/) are covered:

| Rule | In the app |
| --- | --- |
| 3.1.3(e) real-world services use outside payment | Square's payment page |
| 3.1.3(f) no selling the web product in the app | No price, plan, trial or billing text in the app |
| 4.8 login options | Customers use a texted code. Owners use email or Sign in with Apple |
| 5.1.1(v) account deletion, no forced sign-in | Delete in the app. **Risk:** the app asks for a phone number before showing anything, and Apple can reject that. If it does, let people look around first and ask when they book |

**Risk to know about:** when an owner's subscription lapses, the app says only "Online booking is off right now." Do not add a link to billing there.

## Google Play

- [ ] Play Console account. A **personal** account made after November 13, 2023 needs [12 testers for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465) before release, so use an organization account or start early
- [ ] Targets Android 16 (API 36), [required for new apps since August 31, 2026](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en). React Native 0.88 sets 36. Confirm it on the first build
- [ ] Firebase project for notifications. Give its `google-services.json` to EAS as `GOOGLE_SERVICES_JSON`
- [ ] Put the signing certificate's SHA-256 on the server, then open `/.well-known/assetlinks.json`
- [ ] Data safety form: the same answers as Apple's
- [ ] Account deletion link: `https://YOUR-ADDRESS/delete-account`
- [ ] App access: the two demo logins
- [ ] Content rating, target audience (adults) and no ads
- [ ] Icon, 1024 x 500 banner and phone screenshots
