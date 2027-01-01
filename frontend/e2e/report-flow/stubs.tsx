import { createElement, type AnchorHTMLAttributes } from "react";

/**
 * Stand-ins for the Next.js and Supabase modules the report screen uses,
 * so the real ReportView runs in a plain page (e2e/report-flow.spec.tsx).
 * Only what the screen calls is here.
 */
const router = { push() {}, replace() {}, back() {}, refresh() {} };
export const useRouter = () => router;
export const usePathname = () => "/diagnoses/flow";
export const useSearchParams = () => new URLSearchParams();

/** next/image: a plain picture of the given size. */
export default function Image({
  src,
  alt,
  width,
  height,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
}) {
  return createElement("img", { src, alt, width, height });
}

/** next/link: a plain link. */
export function Link(
  props: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string },
) {
  return <a {...props} />;
}

/** @/lib/supabase/client: a signed-in session without a network. */
export const createClient = () => ({
  auth: {
    getSession: async () => ({
      data: { session: { access_token: "flow" } },
    }),
    onAuthStateChange: () => ({
      data: { subscription: { unsubscribe() {} } },
    }),
  },
});

/** @/lib/env: the API the test answers (page.route). */
export const apiBase = "http://api.report-flow.test";
export const publicEnv = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_REPLACE_ME",
  NEXT_PUBLIC_API_BASE_URL: apiBase,
};
