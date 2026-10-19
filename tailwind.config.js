/** @type {import('tailwindcss').Config} */

// Theme colors are CSS variables (RGB channels) defined in global.css,
// with a light value on :root and a dark value on .dark:root.
const token = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;

module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  // "class" lets colorScheme.set("light" | "dark" | "system") drive the theme.
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        background: token("background"),
        surface: {
          DEFAULT: token("surface"),
          muted: token("surface-muted"),
        },
        foreground: {
          DEFAULT: token("foreground"),
          muted: token("foreground-muted"),
          subtle: token("foreground-subtle"),
        },
        border: token("border"),
        input: token("input"),
        primary: {
          DEFAULT: token("primary"),
          foreground: token("primary-foreground"),
        },
        secondary: {
          DEFAULT: token("secondary"),
          foreground: token("secondary-foreground"),
        },
        accent: token("accent"),
        highlight: token("highlight"),
        success: token("success"),
        warning: token("warning"),
        error: token("error"),
        info: token("info"),
        canvas: token("canvas"),
        heading: token("heading"),
        brand: {
          DEFAULT: token("brand"),
          deep: token("brand-deep"),
        },
        "on-brand": token("on-brand"),
        mark: token("mark"),
        "on-photo": token("on-photo"),
        wordmark: token("wordmark"),
        tagline: token("tagline"),
        "tagline-on-photo": token("tagline-on-photo"),
        plus: {
          honey: token("plus-honey"),
          text: token("plus-text"),
          deep: token("plus-deep"),
          light: token("plus-light"),
        },
        "on-cta-light": token("on-cta-light"),
        "on-photo-cta": token("on-photo-cta"),
        severity: {
          mild: token("severity-mild"),
          moderate: token("severity-moderate"),
          high: token("severity-high"),
        },
        // Luxury glass layer: see src/components/glass/glass-surface.tsx.
        glass: {
          DEFAULT: token("glass"),
          edge: token("glass-edge"),
        },
      },
      // Families loaded in src/app/_layout.tsx (@expo-google-fonts). One family per weight on native.
      fontFamily: {
        display: ["PlayfairDisplay_600SemiBold"],
        "display-medium": ["PlayfairDisplay_500Medium"],
        "display-italic": ["PlayfairDisplay_500Medium_Italic"],
        sans: ["Inter_400Regular"],
        "sans-medium": ["Inter_500Medium"],
        "sans-semibold": ["Inter_600SemiBold"],
      },
      // Type scale from design/ui-design-system.png: [size, { lineHeight, fontWeight }]
      fontSize: {
        h1: ["32px", { lineHeight: "40px", fontWeight: "600" }],
        h2: ["24px", { lineHeight: "32px", fontWeight: "600" }],
        h3: ["20px", { lineHeight: "28px", fontWeight: "600" }],
        "body-lg": ["16px", { lineHeight: "24px", fontWeight: "400" }],
        "body-md": ["14px", { lineHeight: "20px", fontWeight: "400" }],
        "body-sm": ["12px", { lineHeight: "16px", fontWeight: "400" }],
        "label-lg": ["14px", { lineHeight: "20px", fontWeight: "500" }],
        "label-md": ["12px", { lineHeight: "16px", fontWeight: "500" }],
        "label-sm": ["10px", { lineHeight: "14px", fontWeight: "500" }],
      },
    },
  },
  plugins: [],
};
