import type { Metadata } from "next";
import Landing from "./landing";
import { heroDescription, heroTitle } from "./landing-content";

export const metadata: Metadata = {
  openGraph: {
    title: heroTitle,
    description: heroDescription,
  },
};

export default function LandingPage() {
  return <Landing />;
}
