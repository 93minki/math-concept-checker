import Link from "next/link";
import { HStack } from "@astryxdesign/core/HStack";
import BrandMark from "@/components/brand-mark";
import ThemeButton from "@/components/theme-button";
import { siteName } from "@/lib/site";

export default function LandingHeader() {
  return (
    <header className="landing-header">
      <nav aria-label="주 메뉴" className="landing-header-inner">
        <Link href="/" className="landing-brand">
          <BrandMark />
          <strong>{siteName}</strong>
        </Link>
        <HStack gap={2} vAlign="center">
          <Link href="/login" className="landing-login">
            로그인
          </Link>
          <ThemeButton />
        </HStack>
      </nav>
    </header>
  );
}
