import type { Metadata, Viewport } from "next";
import { LanguageProvider } from "@/components/LanguageProvider";
import { NativeBack } from "@/components/NativeBack";
import "./globals.css";

export const metadata: Metadata = {
  title: "Janki Ghat Seva | जानकी घाट सेवा",
  description:
    "Book cremation slots and Antyeshti services at Sultanganj Ghat. An initiative by Janki Niwas, Sultanganj, Bihar.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FAFAF9",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <LanguageProvider>
          <NativeBack />
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
