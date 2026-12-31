import type { Metadata } from "next";
import { siteName } from "@/lib/site";
import History from "./history";

// Tabs tell the pages apart (plan #58 F17).
export const metadata: Metadata = { title: `지난 기록 · ${siteName}` };

export default function HistoryPage() {
  return (
    <main className="study-page">
      <History />
    </main>
  );
}
