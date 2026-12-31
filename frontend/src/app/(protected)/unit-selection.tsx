"use client";
import StatusScreen from "@/components/status-screen";
import Mascot from "@/components/mascot";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { VStack } from "@astryxdesign/core/VStack";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TabList, Tab } from "@astryxdesign/core/TabList";
import koKR from "@astryxdesign/core/locales/ko-KR.generated.js";
import { useRouter } from "next/navigation";
import {
  ToggleButton,
  ToggleButtonGroup,
} from "@astryxdesign/core/ToggleButton";
import LearningMap, {
  QuotaBadge,
  ResumeBand,
  Summary,
  type StartState,
  type UnitActions,
} from "./learning-map";
import {
  grades,
  gradeStorageKey,
  initialGrade,
  searchUnits,
  type Grade,
} from "@/lib/unit-progress";
import { quotaName } from "@/lib/stage-names";
import { useEffect, useRef, useState } from "react";
import {
  ApiError,
  authRedirect,
  getUnits,
  getQuota,
  quotaMessage,
  type Quota,
  startDiagnosis,
  type Unit,
} from "@/lib/diagnosis-api";

// Astryx strings in Korean on this page; the grade tabs' arrow-key hint read
// "← → to navigate" (critique F22).
const messages = { "ko-KR": koKR };
const overrides = { "ko-KR": { "@astryx.keyboardHint.toNavigate": "이동" } };

function storedGrade() {
  try {
    return localStorage.getItem(gradeStorageKey);
  } catch {
    return null;
  }
}
function storeGrade(grade: Grade) {
  try {
    localStorage.setItem(gradeStorageKey, grade);
  } catch {
    // Private mode or blocked storage: the grade is simply not remembered.
  }
}

/** 와/과 after a quoted search word: 과 after a final consonant. */
function withParticle(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const batchim = code >= 0 && code <= 11171 && code % 28 !== 0;
  return `‘${word}’${batchim ? "과" : "와"}`;
}

type Confirm = {
  unit: Unit;
  restart: boolean;
  /** "처음부터 다시 풀기": ask about the restart (and the quota at once). */
  askRestart: boolean;
};

export default function UnitSelection() {
  const router = useRouter();
  const [grade, setGrade] = useState<Grade>("중1");
  const conflictRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const gradePicked = useRef(false);
  const [units, setUnits] = useState<Unit[] | null>(null);
  const [unitsError, setUnitsError] = useState(false);
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [searchGrade, setSearchGrade] = useState<Grade | null>(null);
  const [starting, setStarting] = useState<StartState>(null);
  const [startError, setStartError] = useState<number | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [quotaError, setQuotaError] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [conflict, setConflict] = useState<{ unit: Unit; id: string } | null>(
    null,
  );
  useEffect(() => {
    let active = true;
    getQuota()
      .then((data) => {
        if (active) setQuota(data);
      })
      .catch((e) => {
        if (active && !authRedirect(e, router.push)) setQuotaError(true);
      });
    return () => {
      active = false;
    };
  }, [router]);
  useEffect(() => {
    let active = true;
    getUnits()
      .then((data) => {
        if (!active) return;
        setUnits(data);
        // Pick the first grade once; a later reload keeps the student's tab.
        if (!gradePicked.current) {
          gradePicked.current = true;
          setGrade(initialGrade(data, storedGrade()));
        }
      })
      .catch((e) => {
        if (active && !authRedirect(e, router.push)) setUnitsError(true);
      });
    return () => {
      active = false;
    };
  }, [router, reload]);
  useEffect(() => {
    const node = conflictRef.current;
    if (!node) return;
    node.focus();
    if (typeof node.scrollIntoView === "function")
      node.scrollIntoView({ block: "nearest" });
  }, [conflict]);
  const quotaOut = !!quota && !quota.unlimited && quota.remaining === 0;
  function clearStartState() {
    setStartError(null);
    setConflict(null);
  }
  function chooseGrade(value: string) {
    const next = grades.find((item) => item === value);
    if (!next) return;
    setGrade(next);
    storeGrade(next);
    clearStartState();
  }
  function requestStart(unit: Unit, restart = false) {
    if (quotaOut) setConfirm({ unit, restart, askRestart: false });
    else void start(unit, restart);
  }
  async function start(unit: Unit, restart = false) {
    setStarting({ unitId: unit.id, restart });
    setStartError(null);
    setConflict(null);
    try {
      const result = await startDiagnosis(unit.id, restart);
      router.push(`/diagnoses/${result.diagnosis_id}`);
    } catch (e) {
      if (
        e instanceof ApiError &&
        e.status === 409 &&
        e.detail &&
        typeof e.detail === "object" &&
        "code" in e.detail &&
        e.detail.code === "in_progress" &&
        "diagnosis_id" in e.detail &&
        typeof e.detail.diagnosis_id === "string"
      ) {
        // Started elsewhere meanwhile: the unit's main button becomes
        // "이어서 풀기" for that diagnosis, so the box only offers a restart.
        const id = e.detail.diagnosis_id;
        setUnits((list) =>
          list
            ? list.map((item) =>
                item.id === unit.id
                  ? { ...item, in_progress_diagnosis_id: id }
                  : item,
              )
            : list,
        );
        setConflict({ unit, id });
      } else if (!authRedirect(e, router.push)) setStartError(unit.id);
    } finally {
      setStarting(null);
    }
  }
  const actions: UnitActions = {
    starting,
    startError,
    quotaOut,
    start: (unit) => requestStart(unit),
    restart: (unit) => setConfirm({ unit, restart: true, askRestart: true }),
    onSelect: clearStartState,
    conflictNode: (unit) =>
      conflict?.unit.id === unit.id && (
        <section
          ref={conflictRef}
          tabIndex={-1}
          className="unit-conflict stack"
          aria-label="진행 중인 진단"
        >
          <p>
            다른 곳에서 시작한 진단이 있어요. 위의 “이어서 풀기”로 이어서 풀 수
            있어요. 새로 시작하면 지금 풀던 진단은 중단돼요.
          </p>
          <Button
            label={
              starting?.unitId === unit.id && starting.restart
                ? "시작하는 중…"
                : "새로 시작하기"
            }
            variant="secondary"
            size="lg"
            isLoading={starting?.unitId === unit.id && starting.restart}
            isDisabled={starting !== null}
            onClick={() => requestStart(conflict.unit, true)}
          />
          <Button
            label="취소"
            variant="secondary"
            size="lg"
            onClick={() => setConflict(null)}
          />
        </section>
      ),
  };
  const searching = !!query.trim();
  const matches = units ? searchUnits(units, query) : [];
  const shownMatches = matches.filter(
    ({ unit }) => !searchGrade || unit.grade === searchGrade,
  );
  const resume = units?.find((unit) => unit.in_progress_diagnosis_id);
  const firstVisit =
    !!units &&
    units.every(
      (unit) => !unit.latest_result && !unit.in_progress_diagnosis_id,
    );
  const quotaLimit = quota && !quota.unlimited ? quota.limit : null;
  const searchStatus =
    !units || !searching
      ? ""
      : shownMatches.length
        ? `검색 결과 ${shownMatches.length}개${searchGrade ? ` · ${searchGrade}` : ""}`
        : searchGrade && matches.length
          ? `${searchGrade}에는 맞는 결과가 없어요. “전체”를 누르면 다른 학년 결과가 보여요.`
          : `${withParticle(query.trim())} 맞는 단원이나 개념이 없어요. 짧게(예: 방정식) 찾아보거나 학년에서 골라 보세요.`;
  return (
    <InternationalizationProvider
      locale="ko-KR"
      messages={messages}
      overrides={overrides}
    >
      <section className="stack unit-selection">
        <h1>진단할 단원을 골라요</h1>
        {firstVisit && (
          <section className="home-welcome" aria-label="처음 안내">
            <Mascot mood="waving" size={176} />
            <p>
              단원 하나를 고르면 개념마다 문제를 풀어요. 중간에 나가도 저장돼요.
            </p>
          </section>
        )}
        <TextInput
          ref={searchRef}
          label="단원 검색"
          value={query}
          onChange={(value) => {
            setQuery(value);
            if (!value.trim()) setSearchGrade(null);
          }}
          placeholder="단원이나 개념 이름을 입력해요"
          width="100%"
          size="lg"
          hasClear
        />
        {searching ? (
          // While searching, the grades filter the results (F4); the tabs,
          // which would have no selected tab, are not shown.
          <div className="search-head">
            <ToggleButtonGroup
              label="학년 거르기"
              type="single"
              value={searchGrade ?? "all"}
              onChange={(value) =>
                setSearchGrade(grades.find((item) => item === value) ?? null)
              }
              size="lg"
            >
              <ToggleButton value="all" label="전체" />
              {grades.map((item) => (
                <ToggleButton key={item} value={item} label={item} />
              ))}
            </ToggleButtonGroup>
            <QuotaBadge quota={quota} quotaError={quotaError} />
          </div>
        ) : (
          <div className="grade-tabs">
            <TabList
              value={grade}
              onChange={chooseGrade}
              role="tablist"
              aria-label="학년 선택"
              size="lg"
              layout="fill"
            >
              {grades.map((item) => (
                <Tab
                  key={item}
                  id={`grade-tab-${item}`}
                  value={item}
                  label={item}
                  panelId={`grade-panel-${item}`}
                />
              ))}
            </TabList>
          </div>
        )}
        {/* Always in the page so the count is announced as it changes (F5). */}
        <p className="search-count" aria-live="polite" aria-atomic="true">
          {searchStatus}
        </p>
        {units && searching && !shownMatches.length && (
          <Button
            label="검색어 지우기"
            variant="secondary"
            size="lg"
            onClick={() => {
              setQuery("");
              setSearchGrade(null);
              searchRef.current?.focus();
            }}
          />
        )}
        {unitsError && (
          <div role="alert" className="units-error">
            <StatusScreen
              mood="thinking"
              title="단원을 불러오지 못했어요"
              description="인터넷 연결을 확인하고 다시 시도해 주세요."
              compact
              actions={
                <Button
                  label="다시 시도"
                  variant="primary"
                  size="lg"
                  onClick={() => {
                    setUnitsError(false);
                    setReload((count) => count + 1);
                  }}
                />
              }
            />
          </div>
        )}
        {!units && !unitsError && (
          <StatusScreen
            mood="waiting"
            title="단원을 불러오고 있어요."
            live
            compact
          />
        )}
        {units && searching && shownMatches.length > 0 && (
          <LearningMap
            key="search"
            units={units}
            grade={grade}
            search={shownMatches}
            quotaLimit={quotaLimit}
            {...actions}
          />
        )}
        {units && !searching && resume && (
          <ResumeBand unit={resume} grade={grade} />
        )}
        {units && !searching && (
          <Summary
            units={units}
            grade={grade}
            quota={quota}
            quotaError={quotaError}
          />
        )}
        {!searching &&
          grades.map((item) => (
            <div
              key={item}
              id={`grade-panel-${item}`}
              role="tabpanel"
              aria-labelledby={`grade-tab-${item}`}
              hidden={item !== grade}
            >
              {units && item === grade && (
                <LearningMap
                  key={item}
                  units={units.filter((unit) => unit.grade === item)}
                  grade={item}
                  firstVisit={firstVisit}
                  quotaLimit={quotaLimit}
                  {...actions}
                />
              )}
            </div>
          ))}
        <Dialog
          isOpen={confirm !== null}
          onOpenChange={(open) => {
            if (!open) setConfirm(null);
          }}
          purpose="info"
          width={520}
        >
          <Layout
            header={
              <DialogHeader
                title={
                  confirm?.askRestart
                    ? "처음부터 다시 풀까요?"
                    : `오늘 ${quotaName}를 다 썼어요`
                }
              />
            }
            content={
              <LayoutContent>
                {confirm?.askRestart ? (
                  <VStack gap={2}>
                    <p>
                      지금 풀던 진단은 중단돼요. 기본 문제(1단계)를 제출하기
                      전이면 결과가 남지 않고, 심화 문제(2단계)를 풀던 중이면
                      답한 문제까지로 리포트를 만들어요.
                    </p>
                    {quotaOut && <p>{quotaMessage(quota?.limit ?? 3)}</p>}
                  </VStack>
                ) : (
                  <p>{quotaMessage(quota?.limit ?? 3)}</p>
                )}
              </LayoutContent>
            }
            footer={
              <LayoutFooter>
                <HStack gap={2} hAlign="end">
                  <Button
                    label="취소"
                    variant="secondary"
                    onClick={() => setConfirm(null)}
                  />
                  <Button
                    label={
                      confirm?.askRestart ? "새로 시작하기" : "그래도 풀어 두기"
                    }
                    variant="primary"
                    onClick={() => {
                      if (confirm) {
                        const next = confirm;
                        setConfirm(null);
                        void start(next.unit, next.restart);
                      }
                    }}
                  />
                </HStack>
              </LayoutFooter>
            }
          />
        </Dialog>
      </section>
    </InternationalizationProvider>
  );
}
