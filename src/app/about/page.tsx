import type { Metadata } from "next";
import { AboutView } from "@/components/about/AboutView";

export const metadata: Metadata = {
  title: "About us | Janki Ghat Seva",
  description: "Janki Ghat Seva, an initiative by Janki Niwas in Sultanganj, Bihar.",
};

export default function AboutPage() {
  return <AboutView />;
}
