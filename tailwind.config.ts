import type { Config } from "tailwindcss";

// Every stock Tailwind hue is pulled into the Railor Pay palette, so a stray
// text-green-600 or bg-purple-50 still lands on brand. See client/src/styles.
const steel = { 50: "#f3f6f9", 100: "#eaeff4", 200: "#dfe5eb", 300: "#c2ccd6", 400: "#8a96a5", 500: "#687484", 600: "#4e5968", 700: "#313b4a", 800: "#1c2330", 900: "#121721", 950: "#0a0d14" };
const sky = { 50: "#eaf3fb", 100: "#d3e5f6", 200: "#bfd8f0", 300: "#a9cbea", 400: "#7fb6ec", 500: "#2f74bd", 600: "#0b4c95", 700: "#083a78", 800: "#062350", 900: "#041a3b", 950: "#030f24" };
const signal = { 50: "#e6f7ef", 100: "#c9efdd", 200: "#9fe3c4", 300: "#55dba0", 400: "#19c37d", 500: "#12a869", 600: "#0c8a55", 700: "#0a7547", 800: "#0b4a30", 900: "#0b2a1e", 950: "#071c14" };
const peach = { 50: "#fdf0e4", 100: "#fbe0c8", 200: "#f8c396", 300: "#f6b27a", 400: "#ee9f5c", 500: "#e58a35", 600: "#b5651a", 700: "#8f4c0c", 800: "#5c3210", 900: "#2d1f12", 950: "#1f150c" };
const stop = { 50: "#fdecea", 100: "#fbd5d1", 200: "#ffb9b1", 300: "#ff9d93", 400: "#ff6f61", 500: "#d9463c", 600: "#b3261e", 700: "#8f1d17", 800: "#5a1a16", 900: "#331513", 950: "#210d0b" };

export default {
  darkMode: ["class"],
  content: ["./client/index.html", "./client/src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      // Square by default. Only true circles stay round.
      borderRadius: { DEFAULT: "2px", sm: "1px", md: "2px", lg: "2px", xl: "2px", "2xl": "2px", "3xl": "2px" },
      boxShadow: { sm: "none", DEFAULT: "none", md: "none", lg: "var(--shade-pop)", xl: "var(--shade-pop)", "2xl": "var(--shade-pop)" },
      transitionTimingFunction: { DEFAULT: "cubic-bezier(.22,.8,.24,1)" },
      colors: {
        gray: steel, slate: steel, zinc: steel, neutral: steel, stone: steel,
        blue: sky, sky, cyan: sky, indigo: sky, violet: sky, purple: sky, fuchsia: sky,
        green: signal, emerald: signal, teal: signal, lime: signal,
        amber: peach, yellow: peach, orange: peach,
        red: stop, rose: stop, pink: stop,
        // Flat / base colors (regular buttons)
        background: "hsl(var(--background) / <alpha-value>)",
        foreground: "hsl(var(--foreground) / <alpha-value>)",
        border: "hsl(var(--border) / <alpha-value>)",
        input: "hsl(var(--input) / <alpha-value>)",
        card: {
          DEFAULT: "hsl(var(--card) / <alpha-value>)",
          foreground: "hsl(var(--card-foreground) / <alpha-value>)",
          border: "hsl(var(--card-border) / <alpha-value>)",
        },
        popover: {
          DEFAULT: "hsl(var(--popover) / <alpha-value>)",
          foreground: "hsl(var(--popover-foreground) / <alpha-value>)",
          border: "hsl(var(--popover-border) / <alpha-value>)",
        },
        primary: {
          DEFAULT: "hsl(var(--primary) / <alpha-value>)",
          foreground: "hsl(var(--primary-foreground) / <alpha-value>)",
          border: "var(--primary-border)",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary) / <alpha-value>)",
          foreground: "hsl(var(--secondary-foreground) / <alpha-value>)",
          border: "var(--secondary-border)",
        },
        muted: {
          DEFAULT: "hsl(var(--muted) / <alpha-value>)",
          foreground: "hsl(var(--muted-foreground) / <alpha-value>)",
          border: "var(--muted-border)",
        },
        accent: {
          DEFAULT: "hsl(var(--accent) / <alpha-value>)",
          foreground: "hsl(var(--accent-foreground) / <alpha-value>)",
          border: "var(--accent-border)",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive) / <alpha-value>)",
          foreground: "hsl(var(--destructive-foreground) / <alpha-value>)",
          border: "var(--destructive-border)",
        },
        ring: "hsl(var(--ring) / <alpha-value>)",
        chart: {
          "1": "hsl(var(--chart-1) / <alpha-value>)",
          "2": "hsl(var(--chart-2) / <alpha-value>)",
          "3": "hsl(var(--chart-3) / <alpha-value>)",
          "4": "hsl(var(--chart-4) / <alpha-value>)",
          "5": "hsl(var(--chart-5) / <alpha-value>)",
        },
        sidebar: {
          ring: "hsl(var(--sidebar-ring) / <alpha-value>)",
          DEFAULT: "hsl(var(--sidebar) / <alpha-value>)",
          foreground: "hsl(var(--sidebar-foreground) / <alpha-value>)",
          border: "hsl(var(--sidebar-border) / <alpha-value>)",
        },
        "sidebar-primary": {
          DEFAULT: "hsl(var(--sidebar-primary) / <alpha-value>)",
          foreground: "hsl(var(--sidebar-primary-foreground) / <alpha-value>)",
          border: "var(--sidebar-primary-border)",
        },
        "sidebar-accent": {
          DEFAULT: "hsl(var(--sidebar-accent) / <alpha-value>)",
          foreground: "hsl(var(--sidebar-accent-foreground) / <alpha-value>)",
          border: "var(--sidebar-accent-border)"
        },
        status: {
          online: "var(--ok-dot)",
          away: "var(--wait-dot)",
          busy: "var(--bad-dot)",
          offline: "var(--idle-dot)",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        serif: ["var(--font-serif)"],
        mono: ["var(--font-mono)"],
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate"), require("@tailwindcss/typography")],
} satisfies Config;
