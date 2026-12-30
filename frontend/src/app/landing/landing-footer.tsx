import Link from "next/link";
import { siteName } from "@/lib/site";

const email = "alsrl0023@naver.com";

export default function LandingFooter() {
  return (
    <footer className="landing-footer">
      <ul>
        <li>{siteName}</li>
        <li>
          <Link href="/privacy">개인정보 처리 안내</Link>
        </li>
        <li>
          문의 <a href={`mailto:${email}`}>{email}</a>
        </li>
      </ul>
    </footer>
  );
}
