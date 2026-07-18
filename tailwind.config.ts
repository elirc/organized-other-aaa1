import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#17201c",
        moss: "#3f5f4c",
        jade: "#007c73",
        coral: "#cf5c36",
        cloud: "#f7f8f4",
        line: "#d9ded2"
      },
      boxShadow: {
        panel: "0 18px 55px rgba(23, 32, 28, 0.08)"
      }
    }
  },
  plugins: []
};

export default config;
