import type { Metadata } from "next";
import { siteName } from "@/lib/site";
import Reports from "./reports";

export const metadata: Metadata = { title: `내 신고 · ${siteName}` };

export default function ReportsPage() {
  return (
    <main className="study-page">
      <Reports />
    </main>
  );
}
