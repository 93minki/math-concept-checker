import Image from "next/image";
import { Button } from "@astryxdesign/core/Button";
import { VStack } from "@astryxdesign/core/VStack";
import Mascot from "@/components/mascot";
import { heroDescription, heroTitle, signupLabel } from "./landing-content";

const [titleLead, titleRest] = heroTitle.split(", ");
const accent = "개념을 확인";

export default function Hero() {
  return (
    <section className="hero-panel" aria-label="서비스 소개">
      <VStack className="hero-copy" gap={4}>
        <h1 id="hero-title">
          {titleLead}, <br />
          <span>{titleRest.slice(0, accent.length)}</span>
          {titleRest.slice(accent.length)}
        </h1>
        <p className="hero-description">{heroDescription}</p>
        <VStack gap={2}>
          <VStack className="hero-actions">
            <Button
              label={signupLabel}
              variant="primary"
              size="lg"
              href="/signup"
            >
              <span className="hero-button-label">{signupLabel}</span>
            </Button>
            <Button
              label="리포트 예시 보기"
              variant="secondary"
              size="lg"
              href="#sample-report"
            >
              <span className="hero-button-label">리포트 예시 보기</span>
            </Button>
          </VStack>
          <p className="hero-note">하루 3번 진단 · 카카오로 바로 가입</p>
        </VStack>
      </VStack>
      <figure className="hero-art" aria-hidden="true">
        <Image
          className="hero-books"
          src="/images/landing/books.webp"
          alt=""
          width={1254}
          height={1254}
          sizes="(max-width: 599px) 24vw, 12rem"
        />
        <Mascot mood="waving" size={400} preload />
      </figure>
    </section>
  );
}
