import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "var(--bg-canvas)",
        surface: "var(--bg-surface)",
        elevated: "var(--bg-elevated)",
        border: "var(--border-subtle)",
        emerald: {
          DEFAULT: "var(--brand-emerald)",
          deep: "var(--brand-emerald-deep)",
          dim: "var(--brand-emerald-dim)",
          fg: "var(--brand-emerald-fg)",
        },
        ink: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
        },
        danger: "var(--status-danger)",
        warning: "var(--status-warning)",
      },
      fontFamily: {
        sans: ["var(--font-ibm-arabic)", "var(--font-inter)", "system-ui", "sans-serif"],
      },
      borderRadius: {
        lg: "var(--radius-lg)",
        md: "var(--radius-md)",
        sm: "var(--radius-sm)",
      },
    },
  },
  plugins: [],
};

export default config;
