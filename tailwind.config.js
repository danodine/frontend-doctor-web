export default {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Nunito", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        "hola-secondary": "#70C1E3",
        "hola-selected": "#2563EB",
        "hola-primary": "#023c69",
        "hola-success": "#34B233",
        "hola-error": "#FF0000",
        "hola-morning": "#B7E4C7",
        "hola-afternoon": "#FFD6A5",
        "hola-tag": "#d1eded",
        "text-main": "#1C1C1E",
        "text-grey": "#555",
        "text-light-grey": "#A9A9A9",
        "icon-grey": "#9ca3af",
        "border-grey": "#CCCCCC",
        // Legacy support
        secondary: "#70C1E3",
        blackText: "#1C1C1E",
        inputBackground: "#fff",
        error: "#FF0000",
        surface: "#fcf8ff",
        primary: "#1200b9",
        "on-surface": "#1b1b25",
        "surface-container": "#efecfb",
        "surface-container-low": "#f5f2ff",
        "surface-container-high": "#e9e6f5",
      },
      backgroundImage: {
        "hola-gradient":
          "linear-gradient(135deg, rgba(81, 232, 239, 0.66), rgba(67, 144, 246, 0.2), rgba(108, 166, 244, 0.66))",
      },
      fontSize: {
        sectionTitleBig: "22px",
        bigButtonText: "17px",
        textButton: "15px",
      },
      fontWeight: {
        boldFont: "600",
        boldFontBig: "700",
      },
    },
  },
  plugins: [],
};
