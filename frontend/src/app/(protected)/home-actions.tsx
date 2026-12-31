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
import { useAdminRole } from "./admin-role";

export type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  current: (pathname: string) => boolean;
};
export const studentItems: NavItem[] = [
  {
    href: "/",
    label: "학습하기",
    icon: <HomeIcon />,
    current: (path) => path === "/",
  },
  {
    href: "/history",
    label: "지난 기록",
    icon: <HistoryIcon />,
    current: (path) => path.startsWith("/history"),
  },
  {
    href: "/reports",
    label: "내 신고",
    icon: <FlagIcon />,
    current: (path) => path === "/reports",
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
/** Phone header (brand + theme) and bottom tab bar; no hooks of its own. */
export function PhoneNav({
  items,
  home,
  pathname,
}: {
  items: NavItem[];
  home: string;
  pathname: string;
}) {
  return (
    <>
      <header className="protected-header">
        <Link href={home} className="phone-brand">
          <BrandMark />
          <strong>{siteName}</strong>
        </Link>
        <ThemeButton />
      </header>
      <nav aria-label="주 메뉴" className="phone-tabbar">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={item.current(pathname) ? "page" : undefined}
          >
            <span className="phone-tab-icon">{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}

export default function HomeActions() {
  const pathname = usePathname();
  const { signOut, error, busy } = useSignOut();
  const admin = useAdminRole() === "admin";
  const home = admin ? "/admin/reports" : "/";
  const items = [...(admin ? adminItems : studentItems), accountItem];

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
              aria-current={item.current(pathname) ? "page" : undefined}
            >
              {item.icon}
              {item.label}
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
      <PhoneNav items={items} home={home} pathname={pathname} />
      {error && <Banner status="error" title={error} role="alert" />}
    </>
  );
}
