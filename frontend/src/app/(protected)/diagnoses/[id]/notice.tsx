"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { Banner } from "@astryxdesign/core/Banner";

export default function Notice({
  children,
  role = "status",
  label,
}: {
  children: ReactNode;
  role?: "status" | "alert" | "dialog";
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Only an error takes focus; a status is read out where it is and does
  // not pull the reader away (plan #64 F20).
  const takesFocus = role !== "status";
  useEffect(() => {
    if (takesFocus) ref.current?.focus();
  }, [takesFocus]);
  return (
    <div
      ref={ref}
      role={role}
      aria-label={label}
      tabIndex={takesFocus ? -1 : undefined}
    >
      {typeof children === "string" ? (
        <Banner status={role === "alert" ? "error" : "info"} title={children} />
      ) : (
        <Banner
          status={role === "alert" ? "error" : "info"}
          title="안내"
          collapsible={false}
        >
          {children}
        </Banner>
      )}
    </div>
  );
}
