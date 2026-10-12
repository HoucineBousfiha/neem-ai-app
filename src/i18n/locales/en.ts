const en = {
  language: {
    changeLabel: "Change language",
  },
  auth: {
    headline: "Your skin.\nPowered by\nintelligence.",
    subtitle: "Get started and unlock your skin’s potential.",
    continueEmail: "Continue with Email",
    continueGoogle: "Continue with Google",
    continueApple: "Continue with Apple",
    legal: "By continuing, you agree to our <terms>Terms of Service</terms> and <privacy>Privacy Policy</privacy>.",
  },
  emailAuth: {
    back: "Back",
    title: "Continue with email",
    subtitle: "Sign in, or create your account in a moment.",
    emailLabel: "Email address",
    emailPlaceholder: "you@example.com",
    passwordLabel: "Password",
    passwordPlaceholder: "At least 8 characters",
    showPassword: "Show password",
    hidePassword: "Hide password",
    submit: "Continue",
    verifyTitle: "Check your email",
    verifySubtitle: "Enter the 6-digit code we sent to {{email}}.",
    codeLabel: "Verification code",
    verify: "Verify",
    resend: "Send a new code",
    codeResent: "A new code is on its way.",
    useDifferentEmail: "Use a different email",
  },
  authErrors: {
    incorrectPassword: "Incorrect password. Please try again.",
    invalidEmail: "Enter a valid email address.",
    passwordTooShort: "Use at least 8 characters.",
    passwordPwned: "This password has appeared in a data breach. Please choose another one.",
    incorrectCode: "That code is incorrect.",
    expiredCode: "That code has expired. Send a new one.",
    socialAccount: "This email is linked to Google or Apple. Continue with that option instead.",
    tooManyRequests: "Too many attempts. Please wait a moment and try again.",
    generic: "Something went wrong. Please try again.",
  },
  home: {
    greeting: "Hello, {{name}}",
    greetingNoName: "Hello",
    subtitle: "You’re signed in to Neem.",
    signOut: "Log out",
    deleteAccount: "Delete account",
    deleteConfirmTitle: "Delete your account?",
    deleteConfirmMessage: "Your account and personal data will be permanently deleted. This can’t be undone.",
    deleteConfirm: "Delete",
    cancel: "Cancel",
    deleteFailed: "We couldn’t delete your account. Please try again.",
  },
  welcome: {
    tagline: "AI SKINCARE SIMULATOR",
    headline: "Real results.\nPreviewed with AI.",
    subtitle:
      "Choose a face, define your skin concerns, scan a product and see the possible results over time.",
    getStarted: "Get Started",
    previewLabel: "Simulated skin on day 0 and day 90",
    previewHint: "Swipe up or down to reveal more of day 0 or day 90",
    day0: "Day 0",
    day90: "Day 90",
    features: {
      faces: "Realistic\nfaces",
      simulation: "AI-powered\nsimulation",
      science: "Science\ninspired",
    },
  },
};

export default en;

type Strings<T> = { [K in keyof T]: T[K] extends string ? string : Strings<T[K]> };
export type Translation = Strings<typeof en>;
