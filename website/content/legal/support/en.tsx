import Link from "next/link";

import type { LegalDoc, LegalSection } from "@/components/legal/legal-page";
import { legal } from "@/lib/site";

// Answers follow what the app does today; button and menu names match its English text
// (src/i18n/locales/en.ts). Opened from the app's menu: About Neem → Help & Support.

const mail = (address: string) => <a href={`mailto:${address}`}>{address}</a>;

const sections: LegalSection[] = [
  {
    id: "getting-started",
    title: "Getting started",
    content: (
      <>
        <h3>How does a simulation work?</h3>
        <p>
          Choose a face model, describe your skin in your own words (typing, or speaking with the microphone) or pick concern chips, then scan a skincare product. Neem reads the
          product’s label, shows how relevant it is to your concerns, and generates a preview of how the skin of the face model could look on
          Day 0, 30, 60 and 90.
        </p>
        <h3>Do I need to upload a selfie?</h3>
        <p>
          No. Neem never asks for a photo of you. Simulations are shown on realistic AI face models. You can change your face model anytime
          from the menu: <strong>Menu → Your face model</strong>.
        </p>
        <h3>Is this medical advice?</h3>
        <p>
          No. Simulations, skin profiles and routines are AI-generated previews and guidance, not a diagnosis or treatment. Real results vary.
          For a skin condition or a reaction to a product, please see a dermatologist. Before your first simulation, the app asks you to
          confirm you understand this; you only see it once.
        </p>
      </>
    ),
  },
  {
    id: "scanning",
    title: "Scanning a product",
    content: (
      <>
        <h3>Tips for a good scan</h3>
        <ul>
          <li>Photograph the front of the product in good light, with the name and brand in focus.</li>
          <li>If Neem asks for it, add a photo of the ingredient list or the back label.</li>
          <li>Photograph the product alone, without people or documents in the frame.</li>
        </ul>
        <h3>“We couldn’t read this label”</h3>
        <p>
          Try a sharper, well-lit photo of the front, add a photo of the ingredient list, or tap <strong>Type the name</strong> to enter the
          product yourself.
        </p>
        <h3>“This doesn’t look like skincare”</h3>
        <p>
          Neem simulates face skincare products, such as cleansers, serums, moisturizers and sunscreens. Scanning something else doesn’t use your
          free simulation.
        </p>
      </>
    ),
  },
  {
    id: "simulations",
    title: "Simulations and history",
    content: (
      <>
        <h3>My simulation didn’t finish</h3>
        <p>
          Check your connection and tap <strong>Try again</strong>. Days that were already generated are kept, and only the missing ones are
          made again. Your free simulation is only used once a simulation completes.
        </p>
        <h3>Can I close the app while it’s preparing?</h3>
        <p>
          Yes. The simulation keeps going on our servers. Open Neem again later and pick up where you left off; your finished simulation is
          also saved in <strong>History</strong>.
        </p>
        <h3>Where are my past simulations?</h3>
        <p>
          In the <strong>History</strong> tab. Every simulation is saved automatically once it’s ready, and you can reopen it anytime. Each
          card shows the day it was saved, Day 0 next to Day 90, the concerns it was made for and the product used. On a simulation, tap{" "}
          <strong>ⓘ</strong> to see the product it was made with.
        </p>
        <h3>How do I compare two simulations?</h3>
        <p>
          With Neem Plus, open a simulation and tap the compare button just under <strong>ⓘ</strong>, then choose another saved simulation.
          One made on another face is marked <strong>Different face</strong>: part of the difference then comes from the face, not only the
          product. In <strong>Overlay</strong>,
          drag the line across the face; in <strong>Side by side</strong>, the two faces sit next to each other. Slide through Day 0 to Day 90
          to move both at once, and tap <strong>Compare with another</strong> to pick a different one.
        </p>
        <h3>What are the detailed insights?</h3>
        <p>
          With Neem Plus, tap <strong>Detailed insights</strong> under a simulation’s timeline summary. For each concern of the skin profile
          it was made with, you see how much it fades by Day 30, 60 and 90, what on the product’s label that rests on (an ingredient, a claim
          or only the product type), and how quickly that kind of concern tends to respond. They explain the simulation; they aren’t a
          prediction or medical advice.
        </p>
        <h3>Why are Day 30 and Day 60 locked?</h3>
        <p>
          The free simulation includes Day 0 and Day 90. Neem Plus unlocks the full timeline, including for your free simulation.
        </p>
      </>
    ),
  },
  {
    id: "report",
    title: "Skincare Report (PDF)",
    content: (
      <>
        <h3>How do I get my Skincare Report?</h3>
        <p>
          With Neem Plus, open <strong>Menu → Skincare Report</strong>, or tap <strong>Skincare Report</strong> at the top right of the{" "}
          <strong>History</strong> tab. Choose the <strong>Complete Skincare Report</strong> (all your history) or a{" "}
          <strong>Periodic Journey Report</strong> for the last 7, 30 or 90 days, then tap <strong>Generate PDF Report</strong>. You can also
          ask the Neem AI assistant, for example “Make my skincare report”, and tap <strong>Create PDF</strong> on the card it shows.
        </p>
        <h3>Can I get the report of one simulation?</h3>
        <p>
          Yes. In the <strong>History</strong> tab, tap <strong>Download PDF</strong> on the simulation’s card. Neem makes a Simulation
          Report right away, in the same style: that simulation’s days, the skin profile it was made with, the product and what was read from
          its label, and the product’s routine if you set one up. Then your share sheet opens.
        </p>
        <h3>What’s in it?</h3>
        <p>
          Your skin profile, the products you scanned and what was read from their labels, your current routine and reminders, a timeline of
          your activity, your saved simulations with their images, and a summary of your activity. It’s in the app’s language: English,
          French or Arabic.
        </p>
        <h3>How do I save or send it?</h3>
        <p>
          When the PDF is ready, your phone’s share sheet opens: save it to Files, print it, or send it by mail or message. Tap{" "}
          <strong>Share or save</strong> to open it again, or <strong>Preview</strong> to look at it first. Neem doesn’t keep a copy, so save
          it if you want to find it later.
        </p>
        <h3>My period report looks empty</h3>
        <p>
          A periodic report only lists what happened in that period. When nothing new was recorded, it still shows your current skin profile
          and routine. Choose a longer period or the complete report to see everything.
        </p>
      </>
    ),
  },
  {
    id: "routines",
    title: "Routines and reminders",
    content: (
      <>
        <h3>How do I set up a routine?</h3>
        <p>
          After a simulation, tap <strong>Set up my routine</strong>. Choose morning, evening or both, and follow the product’s
          recommendations or pick your own days. Your steps then appear on <strong>Home</strong>, where you can check them off.
        </p>
        <h3>I’m not getting reminders</h3>
        <ul>
          <li>Make sure a reminder time is set for that routine (the bell on the routine screen).</li>
          <li>
            Check that notifications are on for Neem: <strong>Menu → Notifications</strong> opens your phone’s settings.
          </li>
          <li>Reminders only arrive on the days you use the product, and not while a routine is paused.</li>
        </ul>
        <p>From a reminder you can snooze for 15 minutes or an hour.</p>
        <h3>Can I change or pause a routine?</h3>
        <p>
          Yes. Open the product on Home to edit its days, times and reminders, or pause it. Changes apply from today, and your past check-ins
          are kept.
        </p>
      </>
    ),
  },
  {
    id: "assistant",
    title: "Neem AI assistant",
    content: (
      <>
        <h3>What can the assistant do?</h3>
        <p>
          Open the <strong>Neem AI</strong> tab (Neem Plus). Type or speak your question about your skin, a product you scanned, your routine, today’s tasks or a past
          simulation: the assistant already knows them, so you don’t need to explain. It can also offer to start a simulation, pause or resume
          a routine, or tick off a task. Nothing happens until you tap <strong>Confirm</strong> on its card.
        </p>
        <h3>Can I speak instead of typing?</h3>
        <p>
          Yes. Tap the <strong>microphone</strong> in the message field and speak; your words appear as you talk, with a live wave. Tap{" "}
          <strong>✓</strong> when you’re done to place the text in the field, check it, then send it, or <strong>✕</strong> to cancel. The
          first time, allow the microphone (and speech recognition on iPhone). If voice input isn’t available, turn on{" "}
          <strong>Siri &amp; Dictation</strong> in your iPhone’s settings, or Google’s speech services on Android. The same microphone is in
          the box where you describe your skin.
        </p>
        <h3>It asks me to scan a product</h3>
        <p>
          The assistant can only use products you have scanned and whose label could be read. Tap <strong>Scan a product</strong>, then ask
          again.
        </p>
        <h3>How do I save or clear a conversation?</h3>
        <p>
          Tap <strong>⋯</strong> at the top of the assistant. <strong>Save conversation</strong> keeps it in{" "}
          <strong>Saved conversations</strong>, which appears in the same menu once you have saved one. <strong>Clear conversation</strong>{" "}
          deletes a conversation you haven’t saved; a saved one stays in your saved list until you remove it.
        </p>
        <h3>How do I report something the AI made?</h3>
        <p>
          Everything Neem’s AI creates can be reported where you see it. Under an assistant reply, tap <strong>Report this reply</strong>.
          On a simulation, tap <strong>ⓘ</strong>, then <strong>Report a problem with this simulation</strong>. The timeline summary, skin
          profile, product analysis and relevance screens each have a <strong>Report a problem</strong> link at the bottom. Choose what’s
          wrong (for example inaccurate, unsafe or offensive), add a note if you like, and send: it goes straight to the Neem team.
        </p>
        <h3>It won’t answer my question</h3>
        <p>
          The assistant only answers questions about skincare and your Neem data. Its answers are general information, not medical advice: for
          a skin condition or a reaction to a product, see a dermatologist. There is also a daily message limit; if you reach it, try again the
          next day.
        </p>
      </>
    ),
  },
  {
    id: "plus",
    title: "Neem Plus and billing",
    content: (
      <>
        <h3>What does Neem Plus include?</h3>
        <p>
          Up to 5 simulations in any 24 hours (each one frees up 24 hours after it starts; the menu and your profile show how many are left), the full Day 0 to Day 90 timeline with detailed insights for each concern, the Neem AI assistant, your Skincare Report
          (and the report of any single simulation) as a PDF, and comparing two simulations side by side. You can choose a monthly or yearly plan.
        </p>
        <h3>How do I cancel?</h3>
        <p>
          Neem Plus is billed through the App Store or Google Play. Cancel in your store account settings at least 24 hours before it renews. In
          the app, <strong>Profile → Manage subscription</strong> takes you there. Deleting the app or your Neem account doesn’t cancel the
          subscription.
        </p>
        <h3>I paid but don’t have Plus</h3>
        <p>
          Open <strong>Profile → Restore purchases</strong> while signed in with the same Apple ID or Google account you used to pay. If it
          still doesn’t work, contact us with the date of purchase.
        </p>
        <h3>Refunds</h3>
        <p>
          Payments are handled by Apple or Google, so refunds are requested from them: through{" "}
          <a href="https://reportaproblem.apple.com">reportaproblem.apple.com</a> for the App Store, or your Google Play order history.
        </p>
      </>
    ),
  },
  {
    id: "account",
    title: "Account and privacy",
    content: (
      <>
        <h3>I can’t sign in</h3>
        <p>
          Use the same option you signed up with (email, Apple or Google). With email, tap <strong>Forgot password?</strong> on the sign-in
          screen to reset it. Tick <strong>Remember me</strong> to have your email filled in next time on this device.
        </p>
        <h3>How do I change my password?</h3>
        <p>
          If you signed up with email, open your profile, then <strong>Edit profile</strong> → <strong>Change password</strong>. Enter your
          current password and the new one twice. Forgot your current password? Tap <strong>Forgot your current password?</strong>: we email
          you a 6-digit code, then you choose the new password. Your other devices are signed out. Apple and Google accounts have no Neem
          password: they sign in with Apple or Google.
        </p>
        <h3>How old do I need to be?</h3>
        <p>
          You need to be {legal.minimumAge} or older to use Neem. You confirm this when you create your account. See our{" "}
          <Link href="/terms#eligibility">Terms of Service</Link>.
        </p>
        <h3>How do I change the language or the appearance?</h3>
        <p>
          Open the menu: <strong>Language</strong> switches between English, French and Arabic, and <strong>Appearance</strong> between
          Light, Dark and System.
        </p>
        <h3>How do I delete my account?</h3>
        <p>
          Go to <strong>Profile → Delete account</strong>. Your account, skin profiles, scans, simulations, routines, assistant conversations
          and images are permanently deleted. If you signed in with Apple on iPhone, Apple asks you to confirm, so Neem’s Sign in with Apple
          access is removed too. Remember to cancel any subscription in your store account. See our <Link href="/privacy#retention">Privacy Policy</Link> for
          details.
        </p>
        <h3>The app asks me to update</h3>
        <p>
          Your version of Neem is too old to keep working with our service. Tap <strong>Update Neem</strong> to open the App Store or Google
          Play, install the latest version, then open Neem again. Your account and simulations are unchanged.
        </p>
        <h3>Something went wrong and the app stopped</h3>
        <p>
          Tap <strong>Try again</strong> to restart Neem. We’re told about the problem automatically. If it keeps happening, use{" "}
          <strong>Menu → Report a problem</strong> or contact us.
        </p>
      </>
    ),
  },
  {
    id: "contact",
    title: "Contact us",
    content: (
      <>
        <p>
          Couldn’t find your answer? <Link href="/contact">Write to us on the contact page</Link>, or email {mail(legal.supportEmail)}{" "}
          directly. To help us help you faster, include:
        </p>
        <ul>
          <li>the email address of your Neem account;</li>
          <li>your phone model and the app version (shown under <strong>About Neem</strong> in the menu);</li>
          <li>what happened, and a screenshot if you can.</li>
        </ul>
        <p>
          For privacy requests, write to {mail(legal.privacyEmail)}. We usually reply within 2 business days.
        </p>
      </>
    ),
  },
];

export const doc: LegalDoc = {
  metaTitle: "Help & Support",
  metaDescription: "Answers to common questions about Neem, and how to reach us.",
  eyebrow: "Help · Support",
  title: "Help & Support",
  intro: <p>Answers to the questions we hear most, and how to reach us when you need a hand.</p>,
  highlights: [
    { title: "Scanning", body: "Tips for a clear photo, and what to do when a label can’t be read." },
    { title: "Simulations", body: "What to do if one doesn’t finish, and where to find your history." },
    { title: "Neem Plus", body: "Restore a purchase, cancel or ask for a refund." },
    { title: "Contact", body: "Still stuck? Email us from the contact page and we’ll help." },
  ],
  sections,
};
