import type { Metadata } from "next";
import { ContactView } from "@/components/contact/ContactView";

export const metadata: Metadata = {
  title: "Contact us | Janki Ghat Seva",
};

export default function ContactPage() {
  return <ContactView />;
}
