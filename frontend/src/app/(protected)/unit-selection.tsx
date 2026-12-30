"use client";
import StatusScreen from "@/components/status-screen";
import Mascot from "@/components/mascot";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TabList, Tab } from "@astryxdesign/core/TabList";
import koKR from "@astryxdesign/core/locales/ko-KR.generated.js";
import { useRouter } from "next/navigation";
import LearningMap, {
  ArrowIcon,
  Summary,
  UnitRow,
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

export default function UnitSelection() {
  const router = useRouter();
  const [grade, setGrade] = useState<Grade>("중1");
  const conflictRef = useRef<HTMLElement>(null);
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
  const [pendingStart, setPendingStart] = useState<{
    unit: Unit;
    restart: boolean;
  } | null>(null);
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
  function chooseGrade(value: string) {
    const next = grades.find((item) => item === value);
    if (!next) return;
    setGrade(next);
    storeGrade(next);
    if (query.trim()) setSearchGrade(next);
  }
  function requestStart(unit: Unit, restart = false) {
    if (quota && !quota.unlimited && quota.remaining === 0)
      setPendingStart({ unit, restart });
    else void start(unit, restart);
  }
  async function start(unit: Unit, restart = false) {
    setStarting({ unitId: unit.id, restart });
    setStartError(null);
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
      )
        setConflict({ unit, id: e.detail.diagnosis_id });
      else if (!authRedirect(e, router.push)) setStartError(unit.id);
    } finally {
      setStarting(null);
    }
  }
  const actions: UnitActions = {
    starting,
    startError,
    start: (unit, restart) => requestStart(unit, restart),
    conflictNode: (unit) =>
      conflict?.unit.id === unit.id && (
        <section
          ref={conflictRef}
          tabIndex={-1}
          className="unit-conflict stack"
          aria-label="진행 중인 진단"
        >
          <p>진행 중인 진단이 있어요. 이어서 풀거나 새로 시작할 수 있어요.</p>
          <Button
            label="이어서 풀기"
            variant="secondary"
            size="lg"
            href={`/diagnoses/${conflict.id}`}
          />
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
        <div className="grade-tabs">
          <TabList
            value={searching ? (searchGrade ?? "") : grade}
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
        {unitsError && (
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
        )}
        {!units && !unitsError && (
          <StatusScreen
            mood="waiting"
            title="단원을 불러오고 있어요."
            live
            compact
          />
        )}
        {units && searching && (
          <section className="search-results" aria-label="검색 결과">
            {shownMatches.length === 0 ? (
              <p>
                {searchGrade && matches.length
                  ? `${searchGrade}에는 검색 결과가 없어요.`
                  : "검색 결과가 없어요."}
              </p>
            ) : (
              <p className="search-count">
                검색 결과 {shownMatches.length}개
                {searchGrade && ` · ${searchGrade}`}
              </p>
            )}
            {searchGrade && (
              <Button
                label="모든 학년 결과 보기"
                variant="ghost"
                size="lg"
                onClick={() => setSearchGrade(null)}
              />
            )}
            {grades.map((item) => {
              const group = shownMatches.filter(
                ({ unit }) => unit.grade === item,
              );
              if (!group.length) return null;
              return (
                <section key={item} className="search-group" aria-label={item}>
                  <h3>{item}</h3>
                  {group.map(({ unit, concept }) => (
                    <UnitRow
                      key={unit.id}
                      unit={unit}
                      actions={actions}
                      foundConcept={concept}
                    />
                  ))}
                </section>
              );
            })}
          </section>
        )}
        {units && !searching && resume && (
          <section className="resume-band" aria-label="이어서 풀기">
            <p>
              <span className="resume-key">풀던 단원:</span>{" "}
              <strong>
                {resume.grade} {resume.number}. {resume.name}
              </strong>
            </p>
            <Button
              label="이어서 풀기"
              icon={<ArrowIcon />}
              variant="primary"
              size="lg"
              width="100%"
              href={`/diagnoses/${resume.in_progress_diagnosis_id}`}
            />
          </section>
        )}
        {units && !searching && (
          <Summary
            units={units}
            grade={grade}
            quota={quota}
            quotaError={quotaError}
          />
        )}
        {grades.map((item) => (
          <div
            key={item}
            id={`grade-panel-${item}`}
            role="tabpanel"
            aria-labelledby={`grade-tab-${item}`}
            hidden={searching || item !== grade}
          >
            {units && !searching && item === grade && (
              <LearningMap
                key={item}
                units={units.filter((unit) => unit.grade === item)}
                grade={item}
                {...actions}
              />
            )}
          </div>
        ))}
        <Dialog
          isOpen={pendingStart !== null}
          onOpenChange={(open) => {
            if (!open) setPendingStart(null);
          }}
          purpose="info"
          width={520}
        >
          <Layout
            header={<DialogHeader title={`오늘 ${quotaName}를 다 썼어요`} />}
            content={
              <LayoutContent>
                <p>{quotaMessage(quota?.limit ?? 3)}</p>
              </LayoutContent>
            }
            footer={
              <LayoutFooter>
                <HStack gap={2} hAlign="end">
                  <Button
                    label="취소"
                    variant="secondary"
                    onClick={() => setPendingStart(null)}
                  />
                  <Button
                    label="그래도 풀어 두기"
                    variant="primary"
                    onClick={() => {
                      if (pendingStart) {
                        const next = pendingStart;
                        setPendingStart(null);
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
