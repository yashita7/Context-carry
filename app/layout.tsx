import type { Metadata, Viewport } from "next";
import "@fontsource-variable/schibsted-grotesk";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Context Carry · Move a long AI chat to another AI",
  description:
    "Paste a long ChatGPT, Claude or Gemini conversation and get one short handoff to continue it anywhere, with your API keys removed.",
};

export const viewport: Viewport = {
  themeColor: "#f5f9ff",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
