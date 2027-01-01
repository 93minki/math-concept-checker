import HomeActions, { PhoneTabs } from "./home-actions";
import { AdminProvider, StudentBody } from "./admin-role";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Viewport } from "next";

// The phone tab bar pads itself with env(safe-area-inset-bottom), which is
// only reported when the page covers the whole screen.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("signup_status")
    .eq("id", claims.sub)
    .maybeSingle();
  if (error) throw new Error("가입 상태를 확인하지 못했어요.");
  if (profile?.signup_status !== "completed") redirect("/signup/complete");
  return (
    <div className="protected-layout">
      {/* The first Tab stop: past the header and sidebar (account
          re-critique F13). A plain in-page link, no script needed. */}
      <a className="skip-link" href="#main-content">
        본문으로 건너뛰기
      </a>
      <AdminProvider>
        <HomeActions />
        <div className="protected-content" id="main-content">
          <StudentBody>{children}</StudentBody>
        </div>
        {/* After the body in the DOM, so Tab reaches the page before the
            phone tab bar (plan #64 F28); it is fixed to the screen bottom. */}
        <PhoneTabs />
      </AdminProvider>
    </div>
  );
}
