import localFont from "next/font/local";

/*
 * Self-hosted (OFL-1.1, from @fontsource 5.3.0; licences and sources in app/font-files/). No request to Google at build or run time.
 * Devanagari subset for the two Noto Devanagari faces. The Latin faces (Geist, Geist Mono, Inter, Kalam) are plain @font-face rules in app/fonts-latin.css.
 */
export const notoSerifDevanagari = localFont({
  src: [
    { path: "./font-files/noto-serif-devanagari-devanagari-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./font-files/noto-serif-devanagari-devanagari-500-normal.woff2", weight: "500", style: "normal" },
  ],
  display: "swap",
  preload: false, // fetched only when a Devanagari glyph is drawn, so English readers never pay for it
  variable: "--font-noto-serif-deva",
});

/*
 * Interface text in Hindi and Nepali (sans, not the serif). Devanagari subset only; Latin letters in a Hindi screen come
 * from the Latin face in the stack. preload is off so English readers never download it: the browser fetches a file only
 * when a Devanagari glyph is drawn. Applied on <html> in app/layout.tsx.
 */
export const notoSansDevanagari = localFont({
  src: [
    { path: "./font-files/noto-sans-devanagari-devanagari-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./font-files/noto-sans-devanagari-devanagari-500-normal.woff2", weight: "500", style: "normal" },
  ],
  display: "swap",
  preload: false,
  variable: "--font-noto-sans-deva",
});
