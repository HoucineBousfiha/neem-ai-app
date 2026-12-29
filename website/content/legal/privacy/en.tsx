import Link from "next/link";

import type { LegalDoc, LegalSection } from "@/components/legal/legal-page";
import { legal } from "@/lib/site";

// Every practice described here is traced to the app's code in LEGAL_REVIEW.md. Names, addresses
// and emails come from lib/site.ts.

const mail = (address: string) => <a href={`mailto:${address}`}>{address}</a>;

const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    content: (
      <>
        <p>
          This Privacy Policy explains how {legal.entityName} (“<strong>Neem</strong>”, “<strong>we</strong>”, “<strong>us</strong>”),
          of {legal.entityAddress.en}, handles personal information when you use the Neem mobile application and related services (the
          “<strong>Service</strong>”), and when you visit this website.
        </p>
        <p>
          For the purposes of data protection law, we are the controller of the personal information described in this policy. If you
          have any question about it, contact us at {mail(legal.privacyEmail)}.
        </p>
        <p>
          This policy should be read together with our <Link href="/terms">Terms of Service</Link>.
        </p>
      </>
    ),
  },
  {
    id: "information-we-collect",
    title: "Information we collect",
    content: (
      <>
        <p>We collect only what we need to run the Service. Depending on how you use Neem, this includes:</p>
        <table>
          <thead>
            <tr>
              <th>Category</th>
              <th>What it includes</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Account details</td>
              <td>
                Your email address, first and last name, and profile photo, as provided when you sign up with email, Apple or Google or
                as you later change them in the app (a photo you choose is stored by our sign-in provider and you can remove it at any
                time); a unique account identifier; your chosen app language; and the date you confirmed, before your first simulation, that
                simulations are AI illustrations and not medical advice. If you use Apple’s “Hide My Email”, we receive the relay address Apple
                gives us.
              </td>
            </tr>
            <tr>
              <td>Skin profile</td>
              <td>
                The description of your skin you type (or speak, with voice input), the concern chips you select (for example acne, dark spots or redness), and the
                profile our AI derives from them: each concern’s severity and the facial areas concerned.
              </td>
            </tr>
            <tr>
              <td>Product photos</td>
              <td>
                Photos you take or choose of a skincare product’s front and, optionally, its label or ingredient list, and what is read from
                them (brand, name, category, ingredients, directions).
              </td>
            </tr>
            <tr>
              <td>Simulation content</td>
              <td>
                The face model you choose, the images generated for you (your personalized Day 0, the previews shown while it is being made,
                and the Day 30, 60 and 90 frames), relevance scores, timeline summaries and the history of your saved simulations. Day 30 and 60
                are made as steps between your Day 0 and Day 90 images.
              </td>
            </tr>
            <tr>
              <td>Routines</td>
              <td>
                The products you add to your schedule, the times of day and days you use them, reminder times, pause status and the tasks
                you tick off.
              </td>
            </tr>
            <tr>
              <td>Assistant conversations</td>
              <td>
                If you use the Neem Assistant (Neem Plus): the messages you send it, its replies, the actions it offers (such as starting a
                simulation or pausing a routine) and whether you confirmed them, and whether you saved a conversation. A saved conversation is
                named after your first message in it.
              </td>
            </tr>
            <tr>
              <td>Your cities</td>
              <td>
                The cities whose products you want to see and the one your orders go to, whether you chose them by hand or with{" "}
                <strong>Use my location</strong>. They are kept on your account, so they are the same on your phone and on this website.
              </td>
            </tr>
            <tr>
              <td>Device and notifications</td>
              <td>
                If you allow notifications: a push notification token, your device platform (iOS or Android), app language and time zone,
                so reminders arrive at the right local time and in your language. The app also keeps a list of the notifications we sent you
                (which reminder or result, and whether you read it), shown in the app’s Notifications screen.
              </td>
            </tr>
            <tr>
              <td>Subscription status</td>
              <td>
                Whether you have Neem Plus, the plan (monthly or yearly), its renewal or expiry date and the store it was bought from. We do
                not receive your payment card details: payments are handled by Apple or Google.
              </td>
            </tr>
            <tr>
              <td>Usage events</td>
              <td>
                Which steps of the app you reached and when: signing up, describing your skin, scanning a product, starting and finishing a
                simulation, saving a routine, seeing the Neem Plus screen, and starting or ending Neem Plus. Each comes with a few details,
                such as a scan’s result or whether you received the free simulation, and your sign-up records the domain of your email
                address (for example gmail.com), never the address itself. They are kept in our own database, never in a third-party
                analytics service.
              </td>
            </tr>
            <tr>
              <td>Diagnostics</td>
              <td>
                Crash reports, error logs, performance traces, the usage and cost of each AI request, counts of the Neem Assistant’s lookups and
                actions (never the content of your messages, unless you report a reply, as described under Sentry below) and, for a sample of sessions, a privacy-masked replay of app screens. These are
                linked to your account identifier only, not to your name or email.
              </td>
            </tr>
          </tbody>
        </table>
        <h3>Stored only on your device</h3>
        <p>
          Your sign-in session is kept in your device’s secure storage (Keychain on iOS, Keystore-backed storage on Android). Your language,
          appearance (light, dark or system) and a few display preferences are saved in a small file on your device and are not sent to
          us. If you tick <strong>Remember me</strong> when you sign in with email, your email address is saved there too, to fill in the
          sign-in screen next time; your password is never stored by the app. If you untick it, the address is removed and you are signed out
          the next time you open the app.
        </p>
        <p>
          The app also keeps a copy of the shop’s latest product lists, for the cities and filters you looked at, so it opens at once. It
          leaves out the words you search for and the products you open.
        </p>
        <p>
          When you create a Skincare Report (Neem Plus), the PDF is made on your device and kept in the app’s private storage only while the
          report screen or card that made it is open, and deleted after an hour at the latest. We don’t receive or keep a copy (see{" "}
          <a href="#skincare-report">The Skincare Report</a>).
        </p>
      </>
    ),
  },
  {
    id: "what-we-dont-collect",
    title: "What we don’t collect",
    content: (
      <>
        <p>Neem is designed to work without the most sensitive kinds of data:</p>
        <ul>
          <li>
            <strong>No photos of you.</strong> Neem never asks for a selfie. Simulations are shown on synthetic AI face models, so we do not
            collect images of your face or any biometric data.
          </li>
          <li>
            <strong>No voice recordings.</strong> The microphone is used only while you speak, after you allow it: a message to the Neem
            Assistant, or the description of your skin. Your phone’s own speech recognition turns your words into text (Apple’s on iPhone, Google’s on Android): on the
            device itself when your language is installed for it, otherwise through Apple’s or Google’s speech service, under their privacy
            terms. Neem never receives or keeps the audio; only the text you choose to keep reaches us, like typed text.
          </li>
          <li>
            <strong>Your location stays on your device.</strong> If you tap <strong>Use my location</strong>, in the app or on this website,
            your phone or browser first asks for your permission. It then works out roughly where you are, with its own location service,
            and Neem finds the nearest city there, on your device. The position is never sent to us or anyone else, and is not saved: we
            only receive the city. It is read once per tap, never in the background, and you can choose your city by hand instead. For
            reminders, we also use your device’s time zone.
          </li>
          <li>
            <strong>No advertising or tracking.</strong> Neem contains no advertising SDKs and no third-party analytics. We do not track you
            across other companies’ apps or websites, and we do not sell or “share” your personal information for cross-context
            behavioral advertising.
          </li>
        </ul>
        <p>
          Camera and photo library access are used only when you choose to photograph or pick a product, and only that photo is uploaded.
          Please photograph the product alone and avoid capturing people, faces or documents in the frame.
        </p>
      </>
    ),
  },
  {
    id: "how-we-use",
    title: "How we use your information",
    content: (
      <>
        <p>We use personal information to:</p>
        <ul>
          <li>create and secure your account, and keep you signed in;</li>
          <li>build your skin profile, analyse the products you scan and work out how relevant they are to your concerns;</li>
          <li>generate, store and show your simulations and their timeline summaries, in the language you choose;</li>
          <li>save your routines and send the reminders and “your simulation is ready” notifications you ask for;</li>
          <li>
            answer your questions in the Neem Assistant using your own Neem data, and carry out the actions you confirm there (Neem Plus);
          </li>
          <li>
            put your records together for the Skincare Report you ask for, a PDF made on your device (Neem Plus), from the app or the Neem
            Assistant;
          </li>
          <li>provide Neem Plus, verify your subscription status and restore purchases;</li>
          <li>
            apply the Service’s rules fairly, for example granting one free simulation per person and enforcing fair-use limits on
            generations;
          </li>
          <li>diagnose crashes and errors, keep the Service reliable and secure, and prevent abuse;</li>
          <li>respond to your requests and comply with our legal obligations.</li>
        </ul>
        <p>
          <strong>No profiling with legal effects.</strong> Our AI produces cosmetic previews and suggestions. It is not used to make decisions
          that produce legal or similarly significant effects about you.
        </p>
      </>
    ),
  },
  {
    id: "ai-processing",
    title: "How our AI features use your data",
    content: (
      <>
        <p>
          Neem’s AI features are powered by OpenAI, which acts as our service provider. To provide them, our servers send OpenAI only what each
          step needs:
        </p>
        <ul>
          <li>your skin description and selected concerns, to build your skin profile;</li>
          <li>your product photos, to identify the product and read its label;</li>
          <li>
            the face model image and your skin concerns, to generate and check your personalized Day 0 and your Day 30, 60 and 90
            frames;
          </li>
          <li>
            for the Neem Assistant: your message, the last few messages of the conversation, your first name, the app language and date, a
            short summary of your account (for example how many products you have scanned), and only the parts of your Neem data a question
            needs (see below).
          </li>
        </ul>
        <p>
          We never send OpenAI your email address, and we send your first name only to the Neem Assistant, so it can address you. For text
          and image analysis and for the Neem Assistant, we instruct OpenAI not to store the request on its platform. Under OpenAI’s API terms, data sent through its API is not used to train OpenAI’s models, and may be retained by OpenAI for a
          limited period for abuse monitoring. We do not use your photos, descriptions or results to train AI models of our own.
        </p>
        <p>
          When a product is identified with high confidence, its brand, name and category are added to a shared product catalog that helps
          recognize the same product for other users. Your photo and your identity are never added to it.
        </p>
        <p>
          A personalized Day 0 shows only one of our synthetic face models with the skin concerns of a skin profile. When another user has
          already had the same face model shown with exactly the same concerns, we may give you a copy of that image instead of generating a
          new one, and a Day 0 made for you may be copied for another user in the same way. The copy is stored in that user’s own private
          folder. It never contains a photo of you, your description, your name or anything else that identifies you, and the other user
          never learns that it came from another account.
        </p>
        <h3>The Neem Assistant</h3>
        <ul>
          <li>
            <strong>Only what a question needs.</strong> To answer, the assistant looks up the relevant parts of your own data: your skin
            profile, the products you scanned and what was read from their labels, your routines and today’s tasks, and your simulations.
            It cannot see anyone else’s data, and it reads your data fresh each time rather than relying on old messages.
          </li>
          <li>
            <strong>Nothing happens without you.</strong> The assistant can offer to start a simulation, pause or resume a routine, or tick
            off a task. Nothing is done until you tap Confirm on its card, and then the same rules apply as anywhere else in the app (Neem
            Plus, fair-use limits). It never changes your skin profile or your saved simulations.
          </li>
          <li>
            <strong>Reports.</strong> If you ask for a report of your skincare, the assistant shows a Skincare Report card. It doesn’t read
            or summarize your records for it: the PDF is made on your device, from your records, when you tap the card.
          </li>
          <li>
            <strong>Skincare only.</strong> The assistant answers questions about skincare and your Neem data, and declines other topics. Its
            answers are general information, not medical advice.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "skincare-report",
    title: "The Skincare Report",
    content: (
      <>
        <p>
          With Neem Plus, you can create a Skincare Report: a PDF of your skin profile, the products you scanned and what was read from
          their labels, your current routine and reminders, a timeline of your recorded activity, your saved simulations with their images,
          and counts of your activity. You choose a complete report or the last 7, 30 or 90 days. From the History tab you can also create
          the report of a single saved simulation: that simulation with its images, the product it was made with and what was read from its
          label, and that product’s routine. Everything below applies to both.
        </p>
        <ul>
          <li>
            <strong>Made on your device.</strong> Our servers send the app your own records (and short-lived signed links to your images),
            and the app lays out and creates the PDF on your device. No AI request is made to create it, and no simulation is generated
            again.
          </li>
          <li>
            <strong>Not kept by us.</strong> We don’t store the PDF or publish it at a web address. On your device it stays in the app’s
            private storage, and is deleted when you close the report or make another one, or after an hour at the latest.
          </li>
          <li>
            <strong>You decide where it goes.</strong> The app opens your device’s share sheet, where you can save the PDF to your files,
            print it or send it to someone. Once you save or send it, the copy is outside Neem, and the app or service you chose (and the
            people you send it to) handle it under their own terms. The report contains your skin description and other personal
            information: share it only with people you trust.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "legal-bases",
    title: "Legal bases (EEA, UK and similar laws)",
    content: (
      <>
        <p>Where the GDPR, the UK GDPR or a similar law applies, we rely on the following legal bases:</p>
        <table>
          <thead>
            <tr>
              <th>Basis</th>
              <th>Used for</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Performance of a contract</td>
              <td>
                Your account, skin profile, product analysis, simulations, routines, reminders, the Neem Assistant, the Skincare Report and
                Neem Plus.
              </td>
            </tr>
            <tr>
              <td>Consent</td>
              <td>
                Push notifications, camera or photo access, your location when you tap Use my location, and microphone and speech recognition access for voice input (given through your
                device’s permission prompts, and withdrawable at any time in your device settings). Where your skin description, or anything you tell the Neem Assistant about
                your skin, could be considered health information, we process it on the basis of your explicit consent, which you give by
                entering it, and you can withdraw it by editing your profile, clearing the conversation or deleting your account.
              </td>
            </tr>
            <tr>
              <td>Legitimate interests</td>
              <td>
                Diagnostics and security, preventing abuse of the free simulation, understanding from usage events where people stop along
                the way, and improving the reliability of the Service. We balance
                these against your rights, and minimize the data used (for example, masking diagnostic replays).
              </td>
            </tr>
            <tr>
              <td>Legal obligation</td>
              <td>Keeping records we are required to keep, and responding to lawful requests.</td>
            </tr>
          </tbody>
        </table>
      </>
    ),
  },
  {
    id: "sharing",
    title: "How we share information",
    content: (
      <>
        <p>
          We do not sell your personal information. We share it only with the service providers that help us run Neem, under contracts that
          limit their use of it to providing their services to us:
        </p>
        <table>
          <thead>
            <tr>
              <th>Provider</th>
              <th>Purpose and data</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Clerk</td>
              <td>Sign-in and account management: email, name, profile photo, sign-in method and sessions.</td>
            </tr>
            <tr>
              <td>Apple, Google</td>
              <td>“Sign in with Apple” and “Continue with Google”, if you choose them; app distribution and in-app purchases.</td>
            </tr>
            <tr>
              <td>Neon</td>
              <td>Database hosting for your account, skin profiles, scans, simulations and routines.</td>
            </tr>
            <tr>
              <td>Expo (EAS)</td>
              <td>Hosting of our application servers, which process every request from the app.</td>
            </tr>
            <tr>
              <td>Inngest</td>
              <td>Running background tasks (simulations, reminders, account deletion) with the identifiers those tasks need.</td>
            </tr>
            <tr>
              <td>ImageKit</td>
              <td>Private storage and delivery of your product photos and generated images.</td>
            </tr>
            <tr>
              <td>OpenAI</td>
              <td>AI analysis, image generation and the Neem Assistant’s replies, as described above.</td>
            </tr>
            <tr>
              <td>RevenueCat</td>
              <td>Managing Neem Plus subscriptions: your account identifier and purchase history from the App Store or Google Play.</td>
            </tr>
            <tr>
              <td>Google Firebase</td>
              <td>Delivering push notifications: your notification token and the reminder text.</td>
            </tr>
            <tr>
              <td>Sentry</td>
              <td>
                Crash reporting, performance monitoring, logs and masked session replays, linked to your account identifier; and the
                problem reports you send from the app, with your name, email, any screenshot you choose to attach and, for a report about
                AI-generated content (a simulation, a summary, a skin profile, a product analysis, a relevance result or an assistant
                reply), which content it concerns and, for an assistant reply, the text of that reply.
              </td>
            </tr>
          </tbody>
        </table>
        <p>
          When you share a Skincare Report from your device’s share sheet, you send it yourself, to the app or person you choose; we are
          not involved in that transfer.
        </p>
        <p>
          We may also disclose information if required by law or a valid legal request, to protect the rights, safety or property of our users,
          the public or Neem, or as part of a merger, acquisition or sale of assets, in which case we will make sure your information remains
          protected by a policy at least as protective as this one.
        </p>
      </>
    ),
  },
  {
    id: "retention",
    title: "Retention and deletion",
    content: (
      <>
        <p>
          We keep your information for as long as your account is open. Your saved simulations stay available to you until you delete them with
          your account.
        </p>
        <p>
          <strong>Product photos.</strong> We keep the photos you take of a product as they are for 30 days. After that, the photo of its label
          or ingredient list is deleted, and the photo of its front is replaced by a small copy, which shows the product in your history,
          routines and reports. What was read from the label stays with your scan.
        </p>
        <p>
          <strong>Assistant conversations.</strong> Your current conversation is kept until you clear it. Clearing a conversation you haven’t
          saved deletes it, with its messages and action records. A saved conversation is kept until you remove it from your saved
          conversations or delete your account. Simulations the assistant started for you stay in your history like any other.
        </p>
        <h3>Deleting your account</h3>
        <p>
          You can delete your account at any time in the app (Profile → Delete account). When you do, we:
        </p>
        <ul>
          <li>delete your account from our sign-in provider, which also signs you out on every device;</li>
          <li>
            if you signed in with Apple on iPhone, ask Apple to revoke Neem’s “Sign in with Apple” access, so your Apple ID is no longer
            linked to Neem (the app asks you to confirm with Apple when you delete; if you close that step, nothing is deleted, and if the
            revocation can’t be completed, your account is still deleted and you can remove Neem in your Apple ID settings under Sign in with Apple);
          </li>
          <li>
            delete, in a single operation, your account record, skin profiles, product scans, simulations, personalized faces, routines,
            completed tasks, Neem Assistant conversations (with their messages and action records), notification history, notification
            devices and subscription record from our database;
          </li>
          <li>delete your customer record and purchase history from RevenueCat;</li>
          <li>delete the folder holding your product photos and generated images from ImageKit, a few minutes later, once any task already running has finished.</li>
        </ul>
        <p>
          <strong>What we keep.</strong> To make sure each person receives only one free simulation, we keep a one-way cryptographic hash of
          your normalized email address. It cannot be reversed into your email and is not linked to any other data about you. Your usage
          events stay in our counts without your account identifier, so they no longer relate to you.
        </p>
        <p>
          Signing out of the app removes your device’s notification token. Diagnostic data is kept by Sentry for 90 days, and residual
          copies may remain in our providers’ encrypted backups for up to 30 days before being overwritten. Deleting your Neem account does
          not cancel a subscription bought through the App Store or Google Play; cancel it in your store account.
        </p>
      </>
    ),
  },
  {
    id: "security",
    title: "Security",
    content: (
      <>
        <p>We protect your information with measures that include:</p>
        <ul>
          <li>encryption in transit (HTTPS) between the app, our servers and our providers;</li>
          <li>verification of your signed session token on every request to our servers;</li>
          <li>
            private image storage: your photos and generated images are not public, and the app shows them through signed links that expire;
          </li>
          <li>secret keys kept only on our servers, never in the app;</li>
          <li>your session stored in your device’s secure storage;</li>
          <li>diagnostics configured to exclude personal details by default, with text and images masked in session replays.</li>
        </ul>
        <p>
          No system is completely secure. If we become aware of a breach affecting your personal information, we will notify you and the
          authorities where the law requires it.
        </p>
      </>
    ),
  },
  {
    id: "your-rights",
    title: "Your choices and rights",
    content: (
      <>
        <h3>In the app</h3>
        <ul>
          <li>
            <strong>Edit</strong> your skin profile at any time; simulations already made keep the profile they were built from.
          </li>
          <li>
            <strong>Assistant conversations</strong>: clear the current conversation, or remove a saved one, from the assistant’s menu.
          </li>
          <li>
            <strong>Skincare Report</strong> (Neem Plus): create a readable PDF of your skin profile, products, routine, activity and
            simulations at any time, from the menu, the History tab or the Neem Assistant, and the report of any single saved simulation from
            its card in the History tab.
          </li>
          <li>
            <strong>Notifications</strong>: turn reminders off for any routine, or disable notifications in your device settings; delete
            any notification, or clear them all, in the app’s Notifications screen.
          </li>
          <li>
            <strong>Camera, photos and microphone</strong>: change access in your device settings (on iPhone, speech recognition too).
          </li>
          <li>
            <strong>Location</strong>: turn it off in your device or browser settings, and change your cities at any time from the city
            button at the top of the shop.
          </li>
          <li>
            <strong>Delete</strong> your account and data, as described above.
          </li>
        </ul>
        <h3>By request</h3>
        <p>
          Depending on where you live, you may have the right to access, correct, delete or receive a copy of your personal information, to
          object to or restrict certain processing, and to withdraw consent at any time (without affecting processing that took place before).
          To exercise these rights, email {mail(legal.privacyEmail)} from the address linked to your account. A request for a copy of
          your data is open to everyone, with or without Neem Plus, and covers all the personal information we hold about you, not only
          what the Skincare Report shows. We will respond within the time
          the law requires (usually one month), and may need to verify your identity first.
        </p>
        <p>
          If you are in the EEA or the UK, you may also lodge a complaint with your local data protection authority. Residents of California and
          other US states with privacy laws have the rights described above; we do not sell or share personal information, and we will not
          discriminate against you for exercising your rights.
        </p>
      </>
    ),
  },
  {
    id: "international-transfers",
    title: "International transfers",
    content: (
      <p>
        Our providers may process information in the United States and other countries outside your own. Our database
        is hosted in the United States (AWS US East), and our application server runs on Cloudflare’s global network. Where information is transferred out of the EEA, the UK or Switzerland, we rely on appropriate
        safeguards such as the European Commission’s Standard Contractual Clauses or an adequacy decision.
      </p>
    ),
  },
  {
    id: "children",
    title: "Children",
    content: (
      <p>
        Neem is not intended for anyone under {legal.minimumAge}, and we do not knowingly collect personal information from children. If you
        believe a child has given us personal information, contact us at {mail(legal.privacyEmail)} and we will delete it.
      </p>
    ),
  },
  {
    id: "this-website",
    title: "This website",
    content: (
      <>
        <p>
          The pages that present Neem, the blog and this policy set no cookies. The shop, where you browse, order and sign in, uses a few
          cookies and keeps some information in your browser. All of it is there to make the shop work: we use no advertising cookies, no
          trackers and no analytics from other companies.
        </p>
        <h3>Cookies</h3>
        <table className="cookies">
          <thead>
            <tr>
              <th>Cookie</th>
              <th>What it is for</th>
              <th>How long</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <bdi dir="ltr">neem_city</bdi>
              </td>
              <td>The cities you chose and the one your orders go to, so pages show the right products and delivery fees.</td>
              <td data-label="How long">6 months</td>
            </tr>
            <tr>
              <td>
                <bdi dir="ltr">neem_city_asked</bdi>
              </td>
              <td>That you already answered when we asked for your city, so we don’t ask again.</td>
              <td data-label="How long">6 months</td>
            </tr>
            <tr>
              <td>
                <bdi dir="ltr">neem_fresh</bdi>
              </td>
              <td>The time from which our server must read prices and products again, so you see the latest ones.</td>
              <td data-label="How long">1 minute</td>
            </tr>
            <tr>
              <td>
                <bdi dir="ltr">__session, __client…</bdi>
              </td>
              <td>Set by Clerk, our sign-in provider: whether you are signed in, and keeping you signed in.</td>
              <td data-label="How long">Up to 1 year</td>
            </tr>
            <tr>
              <td>
                <bdi dir="ltr">__cf_bm, _cfuvid</bdi>
              </td>
              <td>Set by Clerk’s own network when the sign-in tools load, to tell people from robots.</td>
              <td data-label="How long">30 minutes, or until you close your browser</td>
            </tr>
          </tbody>
        </table>
        <h3>Kept in your browser</h3>
        <p>The shop also uses your browser’s own storage, which is not sent with every page like a cookie:</p>
        <ul>
          <li>your appearance choice (light, dark or system);</li>
          <li>your cart, the products and shops you opened, and the reviews you reported;</li>
          <li>the name, phone number and address of your last order from this browser, to fill in the next one;</li>
          <li>if you order without an account, the private links to those orders;</li>
          <li>a random visitor number, so our servers can answer you, and limit abuse, when you are not signed in;</li>
          <li>whether you are signed in, and technical information Clerk needs for signing in.</li>
        </ul>
        <p>Pages send us what they need from it: for example, your cart, to show its current prices. When you sign in, your cart and browsing history also join your account.</p>
        <h3>Your control</h3>
        <p>You can delete cookies and stored information in your browser settings at any time. The shop still works, but it forgets your cities, a cart that is not on an account, and the links to orders you placed without one, so keep an order’s link if you need it. If you use a shared computer, delete them when you finish.</p>
        <p>Our hosting provider may process standard server logs, such as IP addresses, to deliver and protect the site.</p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    content: (
      <p>
        We may update this policy as Neem evolves. We will post the new version here with a new “Last updated” date and, if the changes are
        significant, tell you in the app or by email before they take effect.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact us",
    content: (
      <p>
        {legal.entityName}
        <br />
        {legal.entityAddress.en}
        <br />
        Email: {mail(legal.privacyEmail)}
      </p>
    ),
  },
];

export const doc: LegalDoc = {
  metaTitle: "Privacy Policy",
  metaDescription: "How Neem collects, uses, shares and protects your information, and the choices you have.",
  eyebrow: "Legal · Privacy",
  title: "Privacy Policy",
  intro: (
    <p>
      Your skin is personal. Neem is built to need as little of your data as possible, never asks for a photo of you, and lets you delete
      everything from the app at any time.
    </p>
  ),
  highlights: [
    { title: "No selfies", body: "Simulations run on AI face models, never on photos of you." },
    { title: "No ads, no tracking", body: "No advertising SDKs, no third-party analytics, no data sales." },
    { title: "Private by default", body: "Your photos and results are stored privately, behind expiring links." },
    { title: "Delete anytime", body: "One tap in the app removes your account, data and images." },
  ],
  lastUpdated: legal.privacyUpdated,
  sections,
};
