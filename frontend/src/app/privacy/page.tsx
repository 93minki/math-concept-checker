import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@astryxdesign/core/Card";
import { VStack } from "@astryxdesign/core/VStack";
import LandingLayout from "../landing/layout";
import { PrivacyConsentContent } from "../privacy-consent";

export const metadata: Metadata = { title: "개인정보 처리 안내" };

export default function PrivacyPage() {
  return (
    <LandingLayout>
      <main className="landing-privacy">
        <Card>
          <VStack gap={4}>
            <h1>개인정보 처리 안내</h1>
            <PrivacyConsentContent />
          </VStack>
        </Card>
        <Link className="landing-back" href="/">
          처음 화면으로
        </Link>
      </main>
    </LandingLayout>
  );
}
