"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Button } from "@astryxdesign/core/Button";
import { Banner } from "@astryxdesign/core/Banner";
import BrandMark from "@/components/brand-mark";
import ThemeButton from "@/components/theme-button";
import type { ReactNode } from "react";
import { FlagIcon } from "@/components/report-button";
import {
  HistoryIcon,
  HomeIcon,
  LogoutIcon,
  PersonIcon,
} from "@/components/nav-icons";
import { siteName } from "@/lib/site";
import { useSignOut } from "@/lib/use-sign-out";
import { type NavSection, useNavSection } from "@/lib/nav-section";
import {
  isFresh,
  readSeenAt,
  setMenuFresh,
  useMenuFresh,
} from "@/lib/report-format";
import { getMyReports } from "@/lib/reports-api";
import { useEffect, useRef } from "react";
import { useAdminRole } from "./admin-role";

export type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  /** `section`: the place a diagnosis page belongs to (re-critique F5). */
  current: (pathname: string, section?: NavSection) => boolean;
  /** "내 신고": a small dot while a new result waits (re-critique F7). */
  dot?: boolean;
};
const onDiagnosis = (path: string) => path.startsWith("/diagnoses/");
export const studentItems: NavItem[] = [
  {
    href: "/",
    label: "학습하기",
    icon: <HomeIcon />,
    current: (path, section) =>
      path === "/" || (onDiagnosis(path) && section === "learn"),
  },
  {
    href: "/history",
    label: "지난 기록",
    icon: <HistoryIcon />,
    current: (path, section) =>
      path.startsWith("/history") ||
      (onDiagnosis(path) && section === "history"),
  },
  {
    href: "/reports",
    label: "내 신고",
    icon: <FlagIcon />,
    current: (path, section) =>
      path === "/reports" || (onDiagnosis(path) && section === "reports"),
    dot: true,
  },
];
const adminItems: NavItem[] = [
  {
    href: "/admin/reports",
    label: "신고 관리",
    icon: <FlagIcon />,
    current: (path) => path.startsWith("/admin/reports"),
  },
];
export const accountItem: NavItem = {
  href: "/account",
  label: "내 정보",
  icon: <PersonIcon />,
  current: (path) => path === "/account",
};

/**
 * 900px and up: the sidebar (brand, menu, theme, sign out). Below 900px
 * (plan #56 decision 2): a one-line header with the brand and theme button,
 * and a bottom tab bar with text under each icon. Phones sign out from
 * `/account`.
 */
/** Phone header: brand + theme (no hooks of its own). */
export function PhoneHeader({ home }: { home: string }) {
  return (
    <header className="protected-header">
      <Link href={home} className="phone-brand">
        <BrandMark />
        <strong>{siteName}</strong>
      </Link>
      <ThemeButton />
    </header>
  );
}

/**
 * Phone bottom tab bar (no hooks of its own). The layout puts it after the
 * page body, so Tab reaches the body first (plan #64 F28); it is fixed to
 * the bottom of the screen, so where it sits on screen does not change.
 */
export function PhoneTabBar({
  items,
  pathname,
  section = null,
  fresh = false,
}: {
  items: NavItem[];
  pathname: string;
  section?: NavSection;
  fresh?: boolean;
}) {
  return (
    <nav aria-label="주 메뉴" className="phone-tabbar">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.current(pathname, section) ? "page" : undefined}
        >
          <span className="phone-tab-icon">
            {item.icon}
            {item.dot && fresh && <NewDot />}
          </span>
          <span>{item.label}</span>
          {item.dot && fresh && <NewWords />}
        </Link>
      ))}
    </nav>
  );
}

const NewDot = () => <span className="nav-new-dot" aria-hidden="true" />;
const NewWords = () => <span className="visually-hidden">, 새 결과 있음</span>;

/**
 * Re-critique F7: whether "내 신고" has a result handled since this device
 * last opened it, by the list's own rule (`isFresh`, `reports-seen-at`).
 * One list read when the layout mounts (not on every page change); the
 * list itself clears it.
 */
function useReportsDot(student: boolean, pathname: string) {
  const onReports = pathname === "/reports";
  // Opened on "내 신고" itself: the list clears the dot, nothing to read.
  const startedOnReports = useRef(onReports);
  useEffect(() => {
    if (!student || startedOnReports.current) return;
    let active = true;
    getMyReports()
      .then((rows) => {
        if (!active) return;
        const seenAt = readSeenAt();
        setMenuFresh(rows.some((row) => isFresh(row, seenAt)));
      })
      .catch(() => {
        // Only a hint: without it the menu just has no dot.
      });
    return () => {
      active = false;
    };
  }, [student]);
  return useMenuFresh() && !onReports;
}

const menuItems = (admin: boolean) => [
  ...(admin ? adminItems : studentItems),
  accountItem,
];

export default function HomeActions() {
  const pathname = usePathname();
  const section = useNavSection();
  const { signOut, error, busy } = useSignOut();
  const role = useAdminRole();
  const admin = role === "admin";
  const fresh = useReportsDot(role === "student", pathname);
  const home = admin ? "/admin/reports" : "/";
  const items = menuItems(admin);

  return (
    <>
      <aside className="study-sidebar">
        <Link href={home} className="sidebar-brand">
          <BrandMark />
          <strong>{siteName}</strong>
        </Link>
        <nav aria-label="주 메뉴" className="sidebar-nav">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={
                item.current(pathname, section) ? "page" : undefined
              }
            >
              <span className="sidebar-icon">
                {item.icon}
                {item.dot && fresh && <NewDot />}
              </span>
              {item.label}
              {item.dot && fresh && <NewWords />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-actions">
          <ThemeButton />
          <Button
            label="로그아웃"
            variant="ghost"
            onClick={signOut}
            isDisabled={busy}
            icon={<LogoutIcon />}
          />
        </div>
      </aside>
      <PhoneHeader home={home} />
      {error && <Banner status="error" title={error} role="alert" />}
    </>
  );
}

/**
 * The phone tab bar as the layout's last child, after the page body (F28).
 * The dot comes from the store `HomeActions` fills (`useReportsDot`).
 */
export function PhoneTabs() {
  const pathname = usePathname();
  const section = useNavSection();
  const role = useAdminRole();
  const fresh = useMenuFresh() && pathname !== "/reports";
  return (
    <PhoneTabBar
      items={menuItems(role === "admin")}
      pathname={pathname}
      section={section}
      fresh={fresh}
    />
  );
}
