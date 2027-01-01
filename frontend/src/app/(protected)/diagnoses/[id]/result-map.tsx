"use client";
import { useContext, useId, useLayoutEffect, useRef, useState } from "react";
import type { Item } from "@/lib/diagnosis-api";
import { positionLabel, stageTitle } from "@/lib/report-format";
import { resultOf, resultWords } from "@/lib/report-text";
import { DownIcon, ResultMark } from "./solve-icons";
import { StepModeOverride, stepModeFor, type StepMode } from "./step-bar";

/**
 * 문제별 결과 칸 지도 (plan #66 F4, mockup experiments/report-mockups): the
 * solve screen's step bar, one row for 기본 and one for 심화, one cell per
 * question. Right / wrong / not answered by height, outline and marks. The
 * two ways are the solve screen's (`stepModeFor`): every cell a 44px
 * target at 600px and up, else the bars are a picture and "문제 번호로
 * 고르기" unfolds 44px chips.
 */
export function cellName(item: Item, current: boolean) {
  return `${positionLabel(item.stage, item.position)}, ${resultWords[resultOf(item)]}${current ? ", 지금 보는 문제" : ""}`;
}

export default function ResultMap({
  items,
  current,
  onPick,
}: {
  /** In result order (기본 then 심화). */
  items: Item[];
  /** The ID of the question shown below. */
  current: number;
  onPick: (id: number) => void;
}) {
  const id = useId();
  const forced = useContext(StepModeOverride);
  const rowRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<StepMode>("grouped");
  const [open, setOpen] = useState(false);
  const mode = forced ?? measured;
  const rows = [1, 2]
    .map((stage) => items.filter((item) => item.stage === stage))
    .filter((row) => row.length > 0);
  // Both rows keep the same cell width, so 심화 N번 sits under 기본 N번.
  const count = Math.max(0, ...rows.map((row) => row.length));
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row || forced) return;
    const measure = () =>
      setMeasured(
        stepModeFor(
          row.getBoundingClientRect().width,
          count,
          window.innerWidth,
        ),
      );
    measure();
    window.addEventListener("resize", measure);
    if (typeof ResizeObserver === "undefined")
      return () => window.removeEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [count, forced]);
  const grouped = mode === "grouped";
  return (
    <div className="rp-map-wrap" data-map={mode}>
      <div className="rp-map">
        {rows.map((row, index) => {
          const kind = stageTitle(row[0].stage);
          return (
            <div className="rp-row" key={row[0].stage}>
              <b aria-hidden="true">{kind.slice(0, 2)}</b>
              <nav
                className="st"
                aria-label={`${kind} 결과`}
                data-mode={mode}
                style={{ "--n": count } as React.CSSProperties}
              >
                <div className="st-bar">
                  <div className="st-row" ref={index === 0 ? rowRef : null}>
                    <ol
                      className="st-steps"
                      inert={grouped}
                      aria-hidden={grouped ? true : undefined}
                    >
                      {row.map((item) => {
                        const now = item.id === current;
                        const result = resultOf(item);
                        return (
                          <li
                            key={item.id}
                            data-r={result}
                            {...(now ? { "data-current": "" } : {})}
                          >
                            <button
                              type="button"
                              className="st-step"
                              aria-current={now ? "step" : undefined}
                              aria-label={cellName(item, now)}
                              onClick={() => onPick(item.id)}
                            >
                              <span className="st-lane" aria-hidden="true">
                                {now && (
                                  <span className="st-num">
                                    {item.position}
                                  </span>
                                )}
                                {/* Re-critique F27: the cross stays on the
                                    wrong question being shown too. */}
                                {result === "bad" && (
                                  <span className="st-flag" data-k="bad">
                                    <ResultMark
                                      kind="bad"
                                      size={12}
                                      stroke={3.2}
                                    />
                                  </span>
                                )}
                              </span>
                              <span className="st-seg" aria-hidden="true" />
                              <span className="st-tip" aria-hidden="true">
                                {item.position}번
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                </div>
              </nav>
            </div>
          );
        })}
      </div>
      {grouped && (
        <>
          <button
            type="button"
            className="rp-map-toggle"
            aria-expanded={open}
            aria-controls={`${id}-panel`}
            onClick={() => setOpen(!open)}
          >
            <span>문제 번호로 고르기</span>
            <DownIcon />
          </button>
          <div className="rp-panel" id={`${id}-panel`} hidden={!open}>
            {rows.map((row) => (
              <div key={row[0].stage} className="rp-panel-row">
                <b>{stageTitle(row[0].stage)}</b>
                <ul className="sv-chips">
                  {row.map((item) => {
                    const now = item.id === current;
                    const result = resultOf(item);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="sv-chip"
                          data-r={result}
                          aria-current={now ? "step" : undefined}
                          aria-label={cellName(item, now)}
                          onClick={() => onPick(item.id)}
                        >
                          {item.position}
                          {result !== "none" && (
                            <span className="sv-mark">
                              <ResultMark kind={result} size={11} stroke={3} />
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
