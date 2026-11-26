import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  FileText,
  MessageSquare,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  getStressCategoryById,
  STRESS_CATEGORIES,
  type StressCategoryId,
} from '../shared/stressCategories';
import { formatKoreanFullDate } from '../lib/storage';
import type { AnalyticsOverview } from '../types/counseling';

interface AnalyticsDashboardProps {
  overview: AnalyticsOverview | null;
  onAnalyzeAll: () => Promise<number>;
  onGenerateReport: () => Promise<void>;
  onTogglePersonalization: (enabled: boolean) => Promise<void>;
  onChangeRecordCategory: (
    recordId: string,
    categoryId: StressCategoryId,
  ) => Promise<void>;
  onDeleteRecord: (recordId: string) => Promise<void>;
  onOpenThread: (threadId: string) => void;
  onStartFocusedCounseling: (promptText: string) => Promise<void>;
  onGoToCounseling: () => void;
}

type CategoryFilter = 'all' | StressCategoryId;

export function AnalyticsDashboard({
  overview,
  onAnalyzeAll,
  onGenerateReport,
  onTogglePersonalization,
  onChangeRecordCategory,
  onDeleteRecord,
  onOpenThread,
  onStartFocusedCounseling,
  onGoToCounseling,
}: AnalyticsDashboardProps) {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [isTogglingPref, setIsTogglingPref] = useState(false);
  const [updatingRecordId, setUpdatingRecordId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  if (!overview) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-14 text-center sm:px-6 lg:px-8">
        <p className="font-serif text-lg text-[#1C1C1A]">
          분석 데이터를 불러오고 있습니다…
        </p>
      </main>
    );
  }

  const topCategoryMeta = overview.topCategoryId
    ? getStressCategoryById(overview.topCategoryId)
    : null;
  const topCategoryStat = overview.topCategoryId
    ? overview.categories.find((c) => c.categoryId === overview.topCategoryId) ?? null
    : null;

  const filteredRecords =
    selectedCategory === 'all'
      ? overview.records
      : overview.records.filter((r) => r.categoryId === selectedCategory);

  const handleAnalyzeAllClick = async () => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setStatusNotice(null);
    try {
      const count = await onAnalyzeAll();
      setStatusNotice({
        kind: 'success',
        text:
          count > 0
            ? `대화 내용 ${count}건을 스트레스 분야별로 새로 분류했습니다.`
            : '이미 모든 상담 대화가 최신 상태로 분류되어 있습니다.',
      });
    } catch (err) {
      setStatusNotice({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : '대화 기록을 분석하는 중 오류가 발생했습니다.',
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGenerateReportClick = async () => {
    if (isGeneratingReport) return;
    setIsGeneratingReport(true);
    setStatusNotice(null);
    try {
      await onGenerateReport();
      setStatusNotice({
        kind: 'success',
        text: '누적된 스트레스 데이터를 바탕으로 맞춤 마음 패턴 리포트를 작성했습니다.',
      });
    } catch (err) {
      setStatusNotice({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : '맞춤 리포트를 생성하는 중 오류가 발생했습니다.',
      });
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handleTogglePersonalizationClick = async () => {
    if (isTogglingPref) return;
    setIsTogglingPref(true);
    setStatusNotice(null);
    try {
      const next = !overview.personalizationEnabled;
      await onTogglePersonalization(next);
      setStatusNotice({
        kind: 'success',
        text: next
          ? '앞으로의 상담에 선생님의 주요 스트레스 패턴을 자연스럽게 반영합니다.'
          : '맞춤 상담 반영을 잠시 껐습니다. 일반 상담 모드로 대화합니다.',
      });
    } catch (err) {
      setStatusNotice({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : '맞춤 상담 설정을 변경하지 못했습니다.',
      });
    } finally {
      setIsTogglingPref(false);
    }
  };

  const handleCategoryChange = async (
    recordId: string,
    nextCategory: StressCategoryId,
  ) => {
    setUpdatingRecordId(recordId);
    setStatusNotice(null);
    try {
      await onChangeRecordCategory(recordId, nextCategory);
    } catch (err) {
      setStatusNotice({
        kind: 'error',
        text:
          err instanceof Error ? err.message : '분류를 수정하지 못했습니다.',
      });
    } finally {
      setUpdatingRecordId(null);
    }
  };

  const maxCategoryCount = Math.max(
    1,
    ...overview.categories.map((c) => c.count),
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      {/* Editorial Header + Action Controls */}
      <header className="flex flex-col justify-between gap-6 border-b border-[#E4E1D8] pb-8 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs text-[#61605A]">
            데이터 분석 · 교사 스트레스 6대 분야 분류 및 맞춤 상담 반영
          </p>
          <h1 className="mt-3 font-serif text-3xl sm:text-4xl font-bold text-[#1C1C1A]">
            선생님의 마음을 가장 자주 흔드는 자리를 살펴봅니다
          </h1>
          <p className="mt-3 max-w-2xl text-[15.5px] leading-[1.75] text-[#52514C]">
            상담실에서 나눈 이야기를 민원·업무·수업·생활지도·동료 관계·정서 소진으로
            분류하여, 다음 대화에서 상담사가 선생님의 상황을 더 깊이 이해하고 위로할 수
            있도록 돕습니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isTogglingPref}
            onClick={() => void handleTogglePersonalizationClick()}
            className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              overview.personalizationEnabled
                ? 'border-[#1E3A2F] bg-[#EDF2EF] text-[#1E3A2F]'
                : 'border-[#D8D4C9] bg-white text-[#52514C] hover:bg-[#F2F0EA]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
            {overview.personalizationEnabled
              ? '맞춤 상담 반영 켜짐'
              : '맞춤 상담 반영 꺼짐'}
          </button>

          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() => void handleAnalyzeAllClick()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A2F] px-4 py-2 text-xs sm:text-sm font-medium text-[#F9F8F5] transition-colors hover:bg-[#162C23] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-4 w-4 ${isAnalyzing ? 'animate-spin' : ''}`}
              strokeWidth={1.75}
            />
            {isAnalyzing
              ? '대화 분류 중…'
              : overview.unanalyzedUserMessages > 0
                ? `미분석 대화 ${overview.unanalyzedUserMessages}건 분석`
                : '대화 분류 새로 확인'}
          </button>
        </div>
      </header>

      {/* Inline Status Feedback */}
      {statusNotice && (
        <div
          role="status"
          className={`mt-6 flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm ${
            statusNotice.kind === 'success'
              ? 'border-[#1E3A2F]/25 bg-[#EDF2EF] text-[#1E3A2F]'
              : 'border-[#B91C1C]/25 bg-[#FEF2F2] text-[#7F1D1D]'
          }`}
        >
          {statusNotice.kind === 'success' ? (
            <Check className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{statusNotice.text}</span>
        </div>
      )}

      {/* Empty State when no messages have been classified yet */}
      {overview.totalAnalyzed === 0 ? (
        <section className="mt-10">
          <div className="rounded-xl border border-[#E4E1D8] bg-white p-8 text-center sm:p-12">
            <h2 className="font-serif text-2xl font-bold text-[#1C1C1A]">
              {overview.unanalyzedUserMessages > 0
                ? `아직 분류되지 않은 상담 이야기 ${overview.unanalyzedUserMessages}건이 있습니다`
                : '상담을 시작하시면 스트레스 분야가 자동으로 분류됩니다'}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-[1.8] text-[#52514C]">
              {overview.unanalyzedUserMessages > 0
                ? '이미 나누신 대화를 지금 한 번에 분석해 드릴 수 있습니다. 분석 결과는 백엔드 서버에 저장되어 앞으로의 상담을 더욱 세심하게 만들어 줍니다.'
                : '상담실에서 이야기를 나누면 백엔드 서버가 자동으로 민원·업무·수업·생활지도·동료 관계·정서 소진으로 분류해 드립니다.'}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {overview.unanalyzedUserMessages > 0 ? (
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void handleAnalyzeAllClick()}
                  className="rounded-lg bg-[#1E3A2F] px-5 py-2.5 text-sm font-medium text-[#F9F8F5] transition-colors hover:bg-[#162C23] disabled:opacity-50"
                >
                  {isAnalyzing
                    ? '대화 분석 중…'
                    : `기존 대화 ${overview.unanalyzedUserMessages}건 지금 분석하기`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onGoToCounseling}
                  className="rounded-lg bg-[#1E3A2F] px-5 py-2.5 text-sm font-medium text-[#F9F8F5] transition-colors hover:bg-[#162C23]"
                >
                  상담실에서 이야기 시작하기
                </button>
              )}
            </div>
          </div>

          {/* Classification Taxonomy Preview */}
          <div className="mt-12">
            <h3 className="font-serif text-xl font-bold text-[#1C1C1A]">
              다독임 6대 교사 스트레스 분류 체계
            </h3>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {STRESS_CATEGORIES.map((cat, idx) => (
                <div
                  key={cat.id}
                  className="rounded-xl border border-[#E4E1D8] bg-[#FCFBF8] p-5"
                >
                  <p className="text-xs text-[#61605A] tabular-nums">
                    0{idx + 1} · {cat.shortLabel}
                  </p>
                  <h4 className="mt-1.5 font-serif text-lg font-bold text-[#1C1C1A]">
                    {cat.label}
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-[#52514C]">
                    {cat.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* Section 1: 2-Column Editorial Distribution + Top Stress Focus */}
          <section className="mt-10 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            {/* Left: Category Distribution Bars */}
            <div className="rounded-xl border border-[#E4E1D8] bg-white p-6 sm:p-8 lg:col-span-7">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#1C1C1A]">
                    분야별 스트레스 분포
                  </h2>
                  <p className="mt-1 text-xs text-[#61605A]">
                    각 분야를 누르면 아래에서 해당 대화 기록만 모아볼 수 있습니다.
                  </p>
                </div>
                <span className="text-xs text-[#61605A] tabular-nums whitespace-nowrap">
                  총 분석 {overview.totalAnalyzed}건
                </span>
              </div>

              <div className="mt-7 space-y-5">
                {overview.categories.map((stat) => {
                  const meta = getStressCategoryById(stat.categoryId);
                  const isFiltered = selectedCategory === stat.categoryId;
                  const widthPercent =
                    stat.count > 0
                      ? Math.max(6, Math.round((stat.count / maxCategoryCount) * 100))
                      : 0;

                  return (
                    <button
                      key={stat.categoryId}
                      type="button"
                      onClick={() =>
                        setSelectedCategory((prev) =>
                          prev === stat.categoryId ? 'all' : stat.categoryId,
                        )
                      }
                      className={`block w-full rounded-lg p-2.5 -mx-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#1E3A2F] ${
                        isFiltered ? 'bg-[#EDF2EF]' : 'hover:bg-[#F7F5EF]'
                      }`}
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-semibold text-[#1C1C1A]">
                            {meta.label}
                          </span>
                          <span className="text-xs text-[#61605A]">
                            {meta.shortLabel}
                          </span>
                        </div>
                        <div className="text-xs text-[#52514C] tabular-nums">
                          {stat.count}건 · {stat.sharePercent}%
                          {stat.count > 0 && ` · 부담도 ${stat.avgIntensity.toFixed(1)}/5`}
                        </div>
                      </div>

                      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#EFECE4]">
                        <div
                          style={{
                            width: `${widthPercent}%`,
                            backgroundColor: meta.barColor,
                          }}
                          className="h-full rounded-full transition-all duration-300"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Top Stress Anchor + Personalized Counseling Trigger */}
            <aside className="flex flex-col justify-between rounded-xl border border-[#E4E1D8] bg-[#FCFBF8] p-6 sm:p-8 lg:col-span-5">
              <div>
                <p className="text-xs text-[#61605A]">가장 큰 스트레스 요인</p>
                <h2 className="mt-2 font-serif text-3xl font-bold text-[#1E3A2F]">
                  {topCategoryMeta?.label ?? '분석 중'}
                </h2>
                {topCategoryStat && (
                  <p className="mt-2 text-sm text-[#52514C] tabular-nums">
                    전체 대화의 {topCategoryStat.sharePercent}% ({topCategoryStat.count}건) · 평균 부담도{' '}
                    {topCategoryStat.avgIntensity.toFixed(1)} / 5.0
                  </p>
                )}

                {topCategoryMeta && (
                  <div className="mt-6 border-t border-[#E4E1D8] pt-5">
                    <p className="text-xs font-medium text-[#61605A]">
                      상담사가 이 분야를 대하는 방식
                    </p>
                    <p className="mt-2 text-sm leading-[1.8] text-[#2A2A27]">
                      {topCategoryMeta.counselingFocus}
                    </p>
                  </div>
                )}

                {overview.topEmotions.length > 0 && (
                  <div className="mt-6 border-t border-[#E4E1D8] pt-5">
                    <p className="text-xs font-medium text-[#61605A]">
                      대화에서 자주 머무른 감정
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-[#1C1C1A] tabular-nums">
                      {overview.topEmotions
                        .map((e) => `${e.emotion} (${e.count})`)
                        .join(' · ')}
                    </p>
                  </div>
                )}
              </div>

              {topCategoryMeta && (
                <div className="mt-8 border-t border-[#E4E1D8] pt-6">
                  <button
                    type="button"
                    onClick={() =>
                      void onStartFocusedCounseling(topCategoryMeta.quickStartPrompt)
                    }
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A2F] px-4 py-2.5 text-sm font-medium text-[#F9F8F5] transition-colors hover:bg-[#162C23] whitespace-nowrap"
                  >
                    {topCategoryMeta.shortLabel} 주제로 맞춤 상담 시작하기
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </aside>
          </section>

          {/* Section 2: AI Deep Personalized Counseling Report */}
          <section className="mt-14 border-t border-[#E4E1D8] pt-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs text-[#61605A]">
                  누적 상담 패턴 심층 해석 · 맞춤 상담 전략
                </p>
                <h2 className="mt-2 font-serif text-2xl font-bold text-[#1C1C1A]">
                  선생님을 위한 맞춤 상담 리포트
                </h2>
              </div>

              <button
                type="button"
                disabled={isGeneratingReport}
                onClick={() => void handleGenerateReportClick()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#D8D4C9] bg-white px-4 py-2 text-xs sm:text-sm font-medium text-[#1C1C1A] transition-colors hover:bg-[#F2F0EA] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4 text-[#1E3A2F]" strokeWidth={1.75} />
                {isGeneratingReport
                  ? '심층 리포트 작성 중…'
                  : overview.latestReport
                    ? '최신 대화로 리포트 다시 쓰기'
                    : '심층 마음 패턴 리포트 생성'}
              </button>
            </div>

            {overview.latestReport ? (
              <div className="mt-7 rounded-xl border border-[#E4E1D8] bg-white p-6 sm:p-10">
                <p className="text-xs text-[#61605A] tabular-nums">
                  {formatKoreanFullDate(overview.latestReport.generatedAt)} 작성 · 분석 기록{' '}
                  {overview.latestReport.basedOnCount}건 기반
                </p>
                <h3 className="mt-2 font-serif text-2xl font-bold text-[#1C1C1A]">
                  {overview.latestReport.headline}
                </h3>

                <div className="mt-6 max-w-3xl space-y-4 text-[15.5px] leading-[1.85] text-[#2A2A27]">
                  {overview.latestReport.patternNarrative
                    .split(/\n{2,}/)
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}
                </div>

                <div className="mt-8 grid grid-cols-1 gap-8 border-t border-[#E4E1D8] pt-7 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-[#61605A]">
                      기록 속에서 발견한 선생님의 강점
                    </p>
                    <p className="mt-2 font-serif text-[15.5px] leading-[1.85] text-[#1C1C1A]">
                      {overview.latestReport.strengthNote}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#61605A]">
                      앞으로 다독임 상담사가 함께하는 방향
                    </p>
                    <p className="mt-2 font-serif text-[15.5px] leading-[1.85] text-[#1E3A2F]">
                      {overview.latestReport.counselorStrategy}
                    </p>
                  </div>
                </div>

                {overview.latestReport.suggestedTopics.length > 0 && (
                  <div className="mt-8 border-t border-[#E4E1D8] pt-6">
                    <p className="text-xs font-medium text-[#61605A]">
                      다음 상담에서 천천히 꺼내보면 좋을 맞춤 주제
                    </p>
                    <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-3">
                      {overview.latestReport.suggestedTopics.map((topic, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => void onStartFocusedCounseling(topic)}
                          className="group rounded-lg border border-[#E4E1D8] bg-[#FCFBF8] p-4 text-left transition-colors hover:border-[#1E3A2F]/40 hover:bg-white"
                        >
                          <span className="block text-sm leading-relaxed text-[#1C1C1A] group-hover:text-[#1E3A2F]">
                            “{topic}”
                          </span>
                          <span className="mt-2 inline-flex items-center gap-1 text-xs text-[#61605A] group-hover:text-[#1E3A2F]">
                            이 주제로 대화하기
                            <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-6 rounded-xl border border-[#E4E1D8] bg-[#FCFBF8] px-6 py-10 text-center">
                <p className="font-serif text-lg text-[#1C1C1A]">
                  아직 생성된 심층 패턴 리포트가 없습니다
                </p>
                <p className="mt-2 text-sm text-[#61605A]">
                  위의 버튼을 누르면 누적된 스트레스 분류 데이터를 종합해 선생님만을 위한 맞춤 상담 방향을 정리해 드립니다.
                </p>
              </div>
            )}
          </section>

          {/* Section 3: Editable Classification Log */}
          <section className="mt-14 border-t border-[#E4E1D8] pt-10">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl font-bold text-[#1C1C1A]">
                  분류된 상담 기록
                </h2>
                <p className="mt-1 text-xs text-[#61605A]">
                  분류가 다르게 느껴진 항목은 오른쪽 선택 상자에서 직접 수정하실 수 있습니다.
                </p>
              </div>

              {/* Interactive Category Filter Bar */}
              <div
                role="tablist"
                aria-label="스트레스 분야 필터"
                className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EFECE4] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === 'all'}
                  onClick={() => setSelectedCategory('all')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedCategory === 'all'
                      ? 'bg-white text-[#1C1C1A] shadow-xs'
                      : 'text-[#61605A] hover:text-[#1C1C1A]'
                  }`}
                >
                  전체{' '}
                  <span className="tabular-nums opacity-75">
                    {overview.totalAnalyzed}
                  </span>
                </button>
                {STRESS_CATEGORIES.map((cat) => {
                  const stat = overview.categories.find(
                    (c) => c.categoryId === cat.id,
                  );
                  const count = stat?.count ?? 0;
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white text-[#1C1C1A] shadow-xs'
                          : 'text-[#61605A] hover:text-[#1C1C1A]'
                      }`}
                    >
                      {cat.shortLabel}{' '}
                      <span className="tabular-nums opacity-75">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredRecords.length === 0 ? (
              <div className="mt-7 rounded-xl border border-[#E4E1D8] bg-[#FCFBF8] px-6 py-12 text-center">
                <p className="text-sm text-[#61605A]">
                  선택하신 분야에 해당하는 상담 기록이 아직 없습니다.
                </p>
              </div>
            ) : (
              <div className="mt-7 divide-y divide-[#E4E1D8] border-t border-b border-[#E4E1D8]">
                {filteredRecords.map((rec) => {
                  const meta = getStressCategoryById(rec.categoryId);
                  const secondaryMeta = rec.secondaryCategoryId
                    ? getStressCategoryById(rec.secondaryCategoryId)
                    : null;

                  return (
                    <article
                      key={rec.id}
                      className="flex flex-col justify-between gap-4 py-6 lg:flex-row lg:items-start"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-[#61605A] tabular-nums">
                          {formatKoreanFullDate(rec.createdAt)} · {meta.label}
                          {secondaryMeta ? ` / ${secondaryMeta.shortLabel}` : ''} · 감정:{' '}
                          {rec.emotion} · 부담도 {rec.intensity}/5
                        </p>
                        <h3 className="mt-2 text-[15.5px] font-medium leading-relaxed text-[#1C1C1A]">
                          {rec.triggerSummary}
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-[#52514C]">
                          상담 배려 포인트: {rec.carePoint}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label="스트레스 분야 재분류"
                          disabled={updatingRecordId === rec.id}
                          value={rec.categoryId}
                          onChange={(e) =>
                            void handleCategoryChange(
                              rec.id,
                              e.target.value as StressCategoryId,
                            )
                          }
                          className="h-9 rounded-lg border border-[#D8D4C9] bg-white px-3 text-xs font-medium text-[#1C1C1A] focus:border-[#1E3A2F] focus:outline-none disabled:opacity-50"
                        >
                          {STRESS_CATEGORIES.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => onOpenThread(rec.threadId)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D8D4C9] bg-white px-3 text-xs font-medium text-[#1C1C1A] transition-colors hover:bg-[#F2F0EA] whitespace-nowrap shrink-0"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-[#1E3A2F]" />
                          대화 열기
                        </button>

                        <button
                          type="button"
                          onClick={() => void onDeleteRecord(rec.id)}
                          aria-label="분석 기록 삭제"
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#61605A] transition-colors hover:bg-[#EFECE4] hover:text-[#1C1C1A]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
