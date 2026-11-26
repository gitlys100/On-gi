import { useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Download,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ASSETS, MOOD_OPTIONS } from '../data/prompts';
import { createMoodCheckInApi } from '../lib/api';
import { formatKoreanFullDate } from '../lib/storage';
import type {
  ArchiveEntry,
  ArchiveItemType,
  ComfortLetterEntry,
  DataSummary,
  MoodCheckEntry,
} from '../types/counseling';
import { EditorialImage } from './EditorialImage';

interface ComfortDrawerProps {
  entries: ArchiveEntry[];
  summary: DataSummary | null;
  onAddMoodEntry: (entry: MoodCheckEntry) => void;
  onDeleteEntry: (id: string) => Promise<void>;
  onOpenLetter: (letter: ComfortLetterEntry) => void;
  onGoToCounseling: () => void;
  onImportBackup: (payload: {
    threads?: unknown[];
    archive?: unknown[];
  }) => Promise<{ importedThreads: number; importedArchive: number }>;
  onClearAllData: () => Promise<void>;
}

type FilterOption = 'all' | ArchiveItemType;

const FILTER_TABS: { id: FilterOption; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'letter', label: '위로 편지' },
  { id: 'quote', label: '간직한 문장' },
  { id: 'mood', label: '마음 기록' },
];

export function ComfortDrawer({
  entries,
  summary,
  onAddMoodEntry,
  onDeleteEntry,
  onOpenLetter,
  onGoToCounseling,
  onImportBackup,
  onClearAllData,
}: ComfortDrawerProps) {
  const [selectedMoodId, setSelectedMoodId] = useState<string>(MOOD_OPTIONS[0].id);
  const [noteInput, setNoteInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [latestReply, setLatestReply] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterOption>('all');
  const [archiveQuery, setArchiveQuery] = useState('');

  // Data management controls
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dataNotice, setDataNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const selectedMood =
    MOOD_OPTIONS.find((m) => m.id === selectedMoodId) ?? MOOD_OPTIONS[0];

  const handleSubmitMood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMsg(null);
    setLatestReply(null);

    try {
      const savedEntry = await createMoodCheckInApi({
        moodId: selectedMood.id,
        moodLabel: selectedMood.label,
        note: noteInput.trim(),
      });

      onAddMoodEntry(savedEntry);
      setLatestReply(savedEntry.comfortReply);
      setNoteInput('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : '위로 답장을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsImporting(true);
    setDataNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { threads?: unknown[]; archive?: unknown[] };
      const res = await onImportBackup(parsed);
      setDataNotice({
        kind: 'success',
        text: `백업에서 대화 ${res.importedThreads}건, 서랍 기록 ${res.importedArchive}건을 서버에 불러왔습니다.`,
      });
    } catch (err) {
      setDataNotice({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'JSON 백업 파일을 읽지 못했습니다. 파일 형식을 확인해 주세요.',
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleConfirmClearAll = async () => {
    setIsClearing(true);
    setDataNotice(null);
    try {
      await onClearAllData();
      setConfirmClearOpen(false);
      setLatestReply(null);
      setDataNotice({
        kind: 'success',
        text: '서버에 저장된 모든 상담 대화와 서랍 기록을 깨끗하게 비웠습니다.',
      });
    } catch (err) {
      setDataNotice({
        kind: 'error',
        text:
          err instanceof Error ? err.message : '기록을 초기화하지 못했습니다.',
      });
    } finally {
      setIsClearing(false);
    }
  };

  const normalizedQuery = archiveQuery.trim().toLowerCase();

  const filteredEntries = entries.filter((entry) => {
    if (filter !== 'all' && entry.type !== filter) return false;
    if (!normalizedQuery) return true;
    if (entry.type === 'letter') {
      return (
        entry.title.toLowerCase().includes(normalizedQuery) ||
        entry.body.toLowerCase().includes(normalizedQuery) ||
        entry.personaName.toLowerCase().includes(normalizedQuery)
      );
    }
    if (entry.type === 'quote') {
      return (
        entry.text.toLowerCase().includes(normalizedQuery) ||
        entry.personaName.toLowerCase().includes(normalizedQuery)
      );
    }
    return (
      entry.moodLabel.toLowerCase().includes(normalizedQuery) ||
      entry.note.toLowerCase().includes(normalizedQuery) ||
      entry.comfortReply.toLowerCase().includes(normalizedQuery)
    );
  });

  const countFor = (tab: FilterOption) =>
    tab === 'all' ? entries.length : entries.filter((e) => e.type === tab).length;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <header className="border-b border-[#E4E1D8] pb-8">
        <p className="text-xs text-[#61605A]">위로 서랍 · 오늘의 마음 날씨</p>
        <h1 className="mt-3 font-serif text-3xl sm:text-4xl font-bold text-[#1C1C1A]">
          힘든 날 다시 꺼내 읽는 선생님만의 서랍
        </h1>
        <p className="mt-3 max-w-2xl text-[15.5px] leading-[1.75] text-[#52514C]">
          오늘의 마음 상태를 짧게 남기면 작은 위로 답장을 전해드립니다. 상담실에서
          간직한 문장과 위로 편지도 모두 백엔드 서버 데이터베이스에 안전하게 보관됩니다.
        </p>
      </header>

      {/* Top 2-Column Balanced Split: Daily Mood Check-In + Stationery Photography */}
      <section className="mt-10 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handleSubmitMood(e)}
          className="flex flex-col justify-between rounded-xl border border-[#E4E1D8] bg-white p-6 sm:p-8 lg:col-span-7"
        >
          <div>
            <h2 className="font-serif text-xl font-bold text-[#1C1C1A]">
              오늘 퇴근길의 마음 날씨는 어떤가요
            </h2>
            <p className="mt-1.5 text-sm text-[#61605A]">
              지금 가장 가까운 마음을 고르고, 남기고 싶은 한 줄이 있다면 적어 주세요.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {MOOD_OPTIONS.map((mood) => {
                const active = mood.id === selectedMoodId;
                return (
                  <button
                    key={mood.id}
                    type="button"
                    onClick={() => setSelectedMoodId(mood.id)}
                    className={`rounded-lg border px-4 py-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#1E3A2F] ${
                      active
                        ? 'border-[#1E3A2F] bg-[#EDF2EF] text-[#1C1C1A]'
                        : 'border-[#E4E1D8] bg-[#FCFBF8] text-[#1C1C1A] hover:border-[#C9C4B8]'
                    }`}
                  >
                    <span className="block text-sm font-medium">{mood.label}</span>
                    <span className="mt-0.5 block text-xs text-[#61605A]">
                      {mood.subtext}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5">
              <label
                htmlFor="mood-note-input"
                className="block text-xs font-medium text-[#52514C]"
              >
                오늘의 짧은 메모 (선택)
              </label>
              <textarea
                id="mood-note-input"
                rows={2}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                maxLength={300}
                placeholder="예: 5교시 수업이 유독 길게 느껴졌어요."
                className="mt-2 w-full resize-none rounded-lg border border-[#D8D4C9] bg-[#FCFBF8] px-3.5 py-2.5 text-sm leading-relaxed text-[#1C1C1A] placeholder:text-[#8E8C84] focus:border-[#1E3A2F] focus:bg-white focus:outline-none"
              />
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-[#B91C1C]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#7F1D1D]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
                <span>{errorMsg}</span>
              </div>
            )}

            {latestReply && (
              <div className="mt-5 border-t border-b border-[#E4E1D8] py-4">
                <p className="text-xs text-[#61605A]">방금 도착한 위로 답장</p>
                <p className="mt-2 font-serif text-[16px] leading-[1.85] text-[#1E3A2F]">
                  {latestReply}
                </p>
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-[#1E3A2F] px-5 py-2.5 text-sm font-medium text-[#F9F8F5] transition-colors hover:bg-[#162C23] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isSubmitting ? '답장을 적는 중…' : '마음 기록하고 답장 받기'}
            </button>
          </div>
        </form>

        <div className="flex flex-col justify-between gap-5 lg:col-span-5">
          <EditorialImage
            src={ASSETS.comfortLetter}
            alt="따뜻한 린넨 식탁 위에 놓인 코튼 편지지, 나무 만년필, 세이지 잎, 그리고 차 한 잔"
            aspectClass="aspect-[4/3] lg:flex-1 lg:aspect-auto min-h-[240px]"
            className="flex flex-1 flex-col"
          />
          <blockquote className="border-t border-[#E4E1D8] pt-5">
            <p className="font-serif text-lg leading-[1.75] text-[#2A2A27]">
              “누군가를 매일 돌보고 가르치는 사람에게도, 아무 조건 없이 기대어 쉴 수 있는 문장이 필요합니다.”
            </p>
          </blockquote>
        </div>
      </section>

      {/* Archive Collection */}
      <section className="mt-14 border-t border-[#E4E1D8] pt-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-serif text-2xl font-bold text-[#1C1C1A]">
            보관된 기록
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search input */}
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A7870]"
                strokeWidth={1.75}
              />
              <input
                type="search"
                value={archiveQuery}
                onChange={(e) => setArchiveQuery(e.target.value)}
                placeholder="서랍 기록 검색…"
                aria-label="보관된 기록 검색"
                className="w-48 sm:w-56 rounded-lg border border-[#DCD8CD] bg-white py-1.5 pl-8 pr-7 text-xs text-[#1C1C1A] placeholder:text-[#8E8C84] focus:border-[#1E3A2F] focus:outline-none"
              />
              {archiveQuery && (
                <button
                  type="button"
                  onClick={() => setArchiveQuery('')}
                  aria-label="검색어 지우기"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#61605A] hover:text-[#1C1C1A]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Interactive segmented filter tabs */}
            <div
              role="tablist"
              aria-label="서랍 분류"
              className="flex items-center gap-1 rounded-lg bg-[#EFECE4] p-1"
            >
              {FILTER_TABS.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#1C1C1A] shadow-xs'
                        : 'text-[#61605A] hover:text-[#1C1C1A]'
                    }`}
                  >
                    {tab.label}{' '}
                    <span className="tabular-nums opacity-75">{countFor(tab.id)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="mt-8 rounded-xl border border-[#E4E1D8] bg-[#FCFBF8] px-6 py-14 text-center">
            <p className="font-serif text-lg text-[#1C1C1A]">
              {archiveQuery
                ? '검색어와 일치하는 기록이 없습니다'
                : '아직 서랍에 담긴 기록이 없습니다'}
            </p>
            <p className="mt-2 text-sm text-[#61605A]">
              {archiveQuery
                ? '다른 단어로 검색하거나 필터를 전체로 변경해 보세요.'
                : '상담실에서 마음에 남는 문장을 저장하거나, 위에서 오늘의 마음 날씨를 기록해 보세요.'}
            </p>
            {archiveQuery ? (
              <button
                type="button"
                onClick={() => {
                  setArchiveQuery('');
                  setFilter('all');
                }}
                className="mt-6 rounded-lg border border-[#D8D4C9] bg-white px-5 py-2.5 text-sm font-medium text-[#1C1C1A] transition-colors hover:bg-[#F2F0EA]"
              >
                검색 초기화
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoToCounseling}
                className="mt-6 rounded-lg bg-[#1E3A2F] px-5 py-2.5 text-sm font-medium text-[#F9F8F5] transition-colors hover:bg-[#162C23] whitespace-nowrap shrink-0"
              >
                상담실로 이동하기
              </button>
            )}
          </div>
        ) : (
          <div className="mt-8 divide-y divide-[#E4E1D8] border-t border-b border-[#E4E1D8]">
            {filteredEntries.map((entry) => {
              if (entry.type === 'letter') {
                return (
                  <article
                    key={entry.id}
                    className="flex flex-col justify-between gap-4 py-6 sm:flex-row sm:items-start"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-[#61605A]">
                        위로 편지 · {entry.personaName} · {formatKoreanFullDate(entry.createdAt)}
                      </p>
                      <h3 className="mt-2 font-serif text-xl font-bold text-[#1C1C1A]">
                        {entry.title}
                      </h3>
                      <p className="mt-2 line-clamp-2 max-w-2xl text-sm leading-[1.75] text-[#52514C]">
                        {entry.body}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenLetter(entry)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D4C9] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1C1A] transition-colors hover:bg-[#F2F0EA] whitespace-nowrap shrink-0"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-[#1E3A2F]" />
                        편지 펼치기
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteEntry(entry.id)}
                        aria-label="편지 삭제"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#61605A] transition-colors hover:bg-[#EFECE4] hover:text-[#1C1C1A]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                );
              }

              if (entry.type === 'quote') {
                return (
                  <article
                    key={entry.id}
                    className="flex flex-col justify-between gap-4 py-6 sm:flex-row sm:items-start"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-[#61605A]">
                        간직한 문장 · {entry.personaName} · {formatKoreanFullDate(entry.createdAt)}
                      </p>
                      <p className="mt-2.5 max-w-3xl whitespace-pre-line font-serif text-[16px] leading-[1.85] text-[#1C1C1A]">
                        {entry.text}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteEntry(entry.id)}
                      aria-label="저장된 문장 삭제"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#61605A] transition-colors hover:bg-[#EFECE4] hover:text-[#1C1C1A]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </article>
                );
              }

              return (
                <article
                  key={entry.id}
                  className="flex flex-col justify-between gap-4 py-6 sm:flex-row sm:items-start"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#61605A]">
                      마음 기록 · {entry.moodLabel} · {formatKoreanFullDate(entry.createdAt)}
                    </p>
                    {entry.note && (
                      <p className="mt-2 text-sm text-[#52514C]">
                        선생님의 메모: “{entry.note}”
                      </p>
                    )}
                    <p className="mt-2.5 max-w-3xl font-serif text-[15.5px] leading-[1.8] text-[#1E3A2F]">
                      {entry.comfortReply}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteEntry(entry.id)}
                    aria-label="마음 기록 삭제"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#61605A] transition-colors hover:bg-[#EFECE4] hover:text-[#1C1C1A]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Backend Server Data Management & Backup Section */}
      <section className="mt-14 border-t border-[#E4E1D8] pt-10">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <p className="text-xs text-[#61605A]">백엔드 서버 데이터베이스 보관 현황</p>
            <h2 className="mt-2 font-serif text-2xl font-bold text-[#1C1C1A]">
              상담 데이터 관리
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#52514C]">
              모든 대화와 위로 서랍 기록은 백엔드 SQLite 데이터베이스에 저장됩니다.
              원하실 때 JSON 파일로 백업하거나 복원하고, 전체 기록을 한 번에 비울 수 있습니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="/api/data/export"
              download
              className="inline-flex items-center gap-2 rounded-lg border border-[#D8D4C9] bg-white px-4 py-2 text-xs sm:text-sm font-medium text-[#1C1C1A] transition-colors hover:bg-[#F2F0EA] whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4 text-[#1E3A2F]" />
              JSON 백업 내보내기
            </a>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D8D4C9] bg-white px-4 py-2 text-xs sm:text-sm font-medium text-[#1C1C1A] transition-colors hover:bg-[#F2F0EA] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4 text-[#1E3A2F]" />
              {isImporting ? '불러오는 중…' : '백업 불러오기'}
            </button>

            {!confirmClearOpen ? (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E4E1D8] px-4 py-2 text-xs sm:text-sm font-medium text-[#61605A] transition-colors hover:border-[#B91C1C]/40 hover:text-[#991B1B] whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-4 w-4" />
                전체 기록 비우기
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] px-3 py-1.5">
                <span className="text-xs font-medium text-[#7F1D1D] whitespace-nowrap">
                  모두 삭제할까요?
                </span>
                <button
                  type="button"
                  disabled={isClearing}
                  onClick={() => void handleConfirmClearAll()}
                  className="rounded-md bg-[#991B1B] px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-[#7F1D1D] disabled:opacity-50 whitespace-nowrap"
                >
                  {isClearing ? '삭제 중…' : '확인 삭제'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(false)}
                  className="rounded-md px-2 py-1 text-xs font-medium text-[#52514C] hover:bg-white whitespace-nowrap"
                >
                  취소
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Clean Unboxed Tabular Summary Strip */}
        {summary && (
          <dl className="mt-8 grid grid-cols-2 gap-6 border-t border-b border-[#E4E1D8] py-6 sm:grid-cols-5">
            <div>
              <dt className="text-xs text-[#61605A]">상담 대화</dt>
              <dd className="mt-1.5 font-serif text-2xl font-bold text-[#1C1C1A] tabular-nums">
                {summary.threadCount}건
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#61605A]">주고받은 메시지</dt>
              <dd className="mt-1.5 font-serif text-2xl font-bold text-[#1C1C1A] tabular-nums">
                {summary.messageCount}개
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#61605A]">위로 편지</dt>
              <dd className="mt-1.5 font-serif text-2xl font-bold text-[#1C1C1A] tabular-nums">
                {summary.letterCount}편
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#61605A]">간직한 문장</dt>
              <dd className="mt-1.5 font-serif text-2xl font-bold text-[#1C1C1A] tabular-nums">
                {summary.quoteCount}건
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#61605A]">마음 날씨 기록</dt>
              <dd className="mt-1.5 font-serif text-2xl font-bold text-[#1C1C1A] tabular-nums">
                {summary.moodCount}건
              </dd>
            </div>
          </dl>
        )}

        {dataNotice && (
          <div
            role="status"
            className={`mt-5 flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
              dataNotice.kind === 'success'
                ? 'border-[#1E3A2F]/25 bg-[#EDF2EF] text-[#1E3A2F]'
                : 'border-[#B91C1C]/25 bg-[#FEF2F2] text-[#7F1D1D]'
            }`}
          >
            {dataNotice.kind === 'success' ? (
              <Check className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{dataNotice.text}</span>
          </div>
        )}
      </section>
    </main>
  );
}
