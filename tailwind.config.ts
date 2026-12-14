import type { Config } from "tailwindcss";

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  // The "dark" class on <html> (set by next-themes) switches the tokens.
  darkMode: "class",
  theme: {
    extend: {
      // Semantic colors: CSS variables defined in globals.css for light and
      // dark mode. Use these instead of fixed palette colors.
      colors: {
        background: token("background"),
        surface: token("surface"),
        muted: { DEFAULT: token("muted"), hover: token("muted-hover") },
        foreground: token("foreground"),
        "muted-foreground": token("muted-foreground"),
        border: token("border"),
        accent: { DEFAULT: token("accent"), hover: token("accent-hover") },
        danger: token("danger"),
        success: token("success"),
        warning: token("warning"),
      },
      borderColor: { DEFAULT: token("border") },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-conic":
          "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
      },
    },
  },
  plugins: [],
};
export default config;
