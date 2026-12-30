import { VStack } from "@astryxdesign/core/VStack";
import LandingFooter from "./landing-footer";
import LandingHeader from "./landing-header";
import "./landing.css";

export default function LandingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <VStack className="landing-shell" width="100%" hAlign="center">
      <LandingHeader />
      {children}
      <LandingFooter />
    </VStack>
  );
}
