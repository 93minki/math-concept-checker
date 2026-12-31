import type { Metadata } from "next";
import { siteName } from "@/lib/site";
import Account from "./account";

// Tabs tell the pages apart (plan #62 F11, like 지난 기록·내 신고).
export const metadata: Metadata = { title: `내 정보 · ${siteName}` };

export default function AccountPage() {
  return (
    <main className="study-page">
      <Account />
    </main>
  );
}
