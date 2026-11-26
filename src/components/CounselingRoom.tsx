import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Check,
  Mail,
  PanelLeft,
  Pencil,
  Pin,
  RotateCcw,
  Search,
  SendHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { COUNSELOR_PERSONAS, getPersonaById, type PersonaId } from '../shared/personas';
import { getStressCategoryById, type StressCategoryId } from '../shared/stressCategories';
import { ASSETS, STARTER_PROMPTS } from '../data/prompts';
import { generateComfortLetter, streamCounselingReply } from '../lib/api';
import { createClientTempId, formatKoreanDate, formatKoreanTime } from '../lib/storage';
import type {
  AnalyticsOverview,
  ChatMessage,
  ChatThread,
  ComfortLetterEntry,
} from '../types/counseling';
import { EditorialImage } from './EditorialImage';

interface CounselingRoomProps {
  threads: ChatThread[];
  activeThreadId: string;
  analytics: AnalyticsOverview | null;
  prefillPrompt: string | null;
  searchQuery: string;
  isSearching: boolean;
  savedQuoteTexts: Set<string>;
  onConsumePrefill: () => void;
  onSearchQueryChange: (q: string) => void;
  onSelectThread: (threadId: string) => void;
  onCreateThread: (personaId: PersonaId) => Promise<void>;
  onSwitchPersonaOnEmptyThread: (threadId: string, personaId: PersonaId) => Promise<void>;
  onRenameThread: (threadId: string, title: string) => Promise<void>;
  onTogglePinThread: (threadId: string, pinned: boolean) => Promise<void>;
  onDeleteThread: (threadId: string) => Promise<void>;
  onUpdateThreadLocal: (threadId: string, updater: (prev: ChatThread) => ChatThread) => void;
  onRefreshSummaryAndAnalytics: () => Promise<void>;
  onSaveQuote: (text: string, personaName: string, threadTitle: string) => Promise<void>;
  onSaveLetter: (letter: ComfortLetterEntry) => void;
  onOpenAnalytics: () => void;
}

export function CounselingRoom({
  threads,
  activeThreadId,
  analytics,
  prefillPrompt,
  searchQuery,
  isSearching,
  savedQuoteTexts,
  onConsumePrefill,
  onSearchQueryChange,
  onSelectThread,
  onCreateThread,
  onSwitchPersonaOnEmptyThread,
  onRenameThread,
  onTogglePinThread,
  onDeleteThread,
  onUpdateThreadLocal,
  onRefreshSummaryAndAnalytics,
  onSaveQuote,
  onSaveLetter,
  onOpenAnalytics,
}: CounselingRoomProps) {
  const activeThread = threads.find((t) => t.id === activeThreadId) ?? threads[0];
  const persona = getPersonaById(activeThread?.personaId ?? 'empathy');
  const topStressMeta =
    analytics?.personalizationEnabled && analytics.topCategoryId
      ? getStressCategoryById(analytics.topCategoryId)
      : null;

  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [isGeneratingLetter, setIsGeneratingLetter] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Inline thread renaming state
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const abortControllerRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const hasUserMessages = activeThread
    ? activeThread.messages.some((m) => m.role === 'user')
    : false;

  useEffect(() => {
    if (prefillPrompt) {
      setInputValue(prefillPrompt);
      onConsumePrefill();
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 60);
    }
  }, [prefillPrompt, onConsumePrefill]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.messages.length, isStreaming]);

  useEffect(() => {
    setErrorMsg(null);
    setLastFailedPrompt(null);
  }, [activeThreadId]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [inputValue]);

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setStreamingMessageId(null);
  };

  const sendMessage = async (rawText: string) => {
    if (!activeThread) return;
    const trimmed = rawText.trim();
    if (!trimmed || isStreaming) return;

    setErrorMsg(null);
    setLastFailedPrompt(null);

    const targetThreadId = activeThread.id;
    const nowIso = new Date().toISOString();

    const tempUserId = createClientTempId('user');
    const tempAssistantId = createClientTempId('model');

    const tempUserMessage: ChatMessage = {
      id: tempUserId,
      role: 'user',
      text: trimmed,
      createdAt: nowIso,
    };

    const tempAssistantPlaceholder: ChatMessage = {
      id: tempAssistantId,
      role: 'model',
      text: '',
      createdAt: nowIso,
    };

    const optimisticTitle =
      activeThread.title === '새로운 상담'
        ? trimmed.length > 24
          ? `${trimmed.slice(0, 24)}…`
          : trimmed
        : activeThread.title;

    onUpdateThreadLocal(targetThreadId, (prev) => ({
      ...prev,
      title: optimisticTitle,
      updatedAt: nowIso,
      messages: [...prev.messages, tempUserMessage, tempAssistantPlaceholder],
    }));

    setInputValue('');
    setIsStreaming(true);
    setStreamingMessageId(tempAssistantId);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let receivedAny = false;
      let currentUserId = tempUserId;
      let currentAssistantId = tempAssistantId;

      await streamCounselingReply({
        threadId: targetThreadId,
        message: trimmed,
        signal: controller.signal,
        onMeta: (meta) => {
          currentUserId = meta.userMessage.id;
          onUpdateThreadLocal(targetThreadId, (prev) => ({
            ...prev,
            title: meta.threadTitle,
            messages: prev.messages.map((m) =>
              m.id === tempUserId ? meta.userMessage : m,
            ),
          }));
        },
        onChunk: (chunkText) => {
          receivedAny = true;
          onUpdateThreadLocal(targetThreadId, (prev) => ({
            ...prev,
            updatedAt: new Date().toISOString(),
            messages: prev.messages.map((m) =>
              m.id === currentAssistantId ? { ...m, text: m.text + chunkText } : m,
            ),
          }));
        },
        onSavedAssistant: (savedMsg, stressCategoryId: StressCategoryId | null) => {
          onUpdateThreadLocal(targetThreadId, (prev) => ({
            ...prev,
            updatedAt: savedMsg.createdAt,
            topCategoryId: stressCategoryId ?? prev.topCategoryId ?? null,
            messages: prev.messages.map((m) =>
              m.id === currentAssistantId ? savedMsg : m,
            ),
          }));
          currentAssistantId = savedMsg.id;
        },
      });

      if (!receivedAny) {
        onUpdateThreadLocal(targetThreadId, (prev) => ({
          ...prev,
          messages: prev.messages.filter(
            (m) => m.id !== currentAssistantId && m.id !== currentUserId,
          ),
        }));
      } else {
        void onRefreshSummaryAndAnalytics();
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        onUpdateThreadLocal(targetThreadId, (prev) => ({
          ...prev,
          messages: prev.messages.filter(
            (m) => m.id !== tempAssistantId || m.text.trim().length > 0,
          ),
        }));
        void onRefreshSummaryAndAnalytics();
      } else {
        const message =
          err instanceof Error
            ? err.message
            : '답장을 불러오는 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
        setErrorMsg(message);
        setLastFailedPrompt(trimmed);
        onUpdateThreadLocal(targetThreadId, (prev) => ({
          ...prev,
          messages: prev.messages.filter(
            (m) => m.id !== tempAssistantId && m.id !== tempUserId,
          ),
        }));
      }
    } finally {
      abortControllerRef.current = null;
      setIsStreaming(false);
      setStreamingMessageId(null);
    }
  };

  const handleComposeLetter = async () => {
    if (!activeThread || !hasUserMessages || isGeneratingLetter || isStreaming) return;
    setIsGeneratingLetter(true);
    setErrorMsg(null);
    try {
      const savedLetter = await generateComfortLetter(activeThread.id);
      onSaveLetter(savedLetter);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '오늘의 편지를 작성하는 중 오류가 발생했습니다.',
      );
    } finally {
      setIsGeneratingLetter(false);
    }
  };

  const handlePersonaClick = async (personaId: PersonaId) => {
    if (isStreaming || !activeThread) return;
    if (!hasUserMessages) {
      await onSwitchPersonaOnEmptyThread(activeThread.id, personaId);
    } else if (personaId !== activeThread.personaId) {
      await onCreateThread(personaId);
    }
    setMobileSidebarOpen(false);
  };

  const handleStartRename = (thread: ChatThread) => {
    setEditingThreadId(thread.id);
    setEditingTitle(thread.title);
  };

  const handleCommitRename = async (threadId: string) => {
    const trimmed = editingTitle.trim();
    setEditingThreadId(null);
    if (!trimmed) return;
    try {
      await onRenameThread(threadId, trimmed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '대화 제목을 수정하지 못했습니다.',
      );
    }
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void sendMessage(inputValue);
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Persona selector */}
      <div className="border-b border-[#E4E1D8] p-5">
        <h2 className="font-serif text-base font-bold text-[#1C1C1A]">상담사 선택</h2>
        <p className="mt-1 text-xs leading-relaxed text-[#61605A]">
          오늘 마음에 가장 편안한 대화 상대를 고르세요.
        </p>
        <div className="mt-3.5 space-y-1.5">
          {COUNSELOR_PERSONAS.map((item) => {
            const selected = item.id === activeThread?.personaId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => void handlePersonaClick(item.id)}
                className={`w-full rounded-lg px-3.5 py-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#1E3A2F] ${
                  selected
                    ? 'bg-[#1E3A2F] text-[#F9F8F5]'
                    : 'text-[#1C1C1A] hover:bg-[#EAE7DF]/70'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-serif text-sm font-bold whitespace-nowrap">
                    {item.name}
                  </span>
                  <span
                    className={`text-[11px] truncate ${
                      selected ? 'text-[#DCE5E0]' : 'text-[#61605A]'
                    }`}
                  >
                    {item.role}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Saved threads with server-backed search, pin, rename, delete */}
      <div className="flex flex-1 flex-col overflow-hidden p-5">
        <div className="flex items-baseline justify-between">
          <h2 className="font-serif text-base font-bold text-[#1C1C1A]">지난 대화</h2>
          <span className="text-xs text-[#61605A] tabular-nums">
            {isSearching ? '검색 중…' : `${threads.length}개`}
          </span>
        </div>

        {/* Search bar */}
        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A7870]"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="대화 제목·내용 검색…"
            aria-label="지난 대화 검색"
            className="w-full rounded-lg border border-[#DCD8CD] bg-white py-2 pl-8 pr-7 text-xs text-[#1C1C1A] placeholder:text-[#8E8C84] focus:border-[#1E3A2F] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange('')}
              aria-label="검색어 지우기"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#61605A] hover:text-[#1C1C1A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-3 flex-1 space-y-1 overflow-y-auto sanctuary-scroll pr-1">
          {threads.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-xs text-[#61605A]">검색 조건에 맞는 대화가 없습니다.</p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchQueryChange('')}
                  className="mt-2 text-xs font-medium text-[#1E3A2F] underline underline-offset-4"
                >
                  전체 대화 보기
                </button>
              )}
            </div>
          ) : (
            threads.map((thread) => {
              const isActive = thread.id === activeThread?.id;
              const isEditing = editingThreadId === thread.id;
              const threadPersona = getPersonaById(thread.personaId);

              return (
                <div
                  key={thread.id}
                  className={`group rounded-lg transition-colors duration-150 ${
                    isActive ? 'bg-[#EAE7DF]' : 'hover:bg-[#EFECE4]/70'
                  }`}
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleCommitRename(thread.id);
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-2"
                    >
                      <input
                        type="text"
                        autoFocus
                        maxLength={80}
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditingThreadId(null);
                        }}
                        aria-label="대화 제목 수정"
                        className="min-w-0 flex-1 rounded border border-[#1E3A2F] bg-white px-2 py-1 text-xs text-[#1C1C1A] focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="제목 저장"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#1E3A2F] text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingThreadId(null)}
                        aria-label="수정 취소"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#61605A] hover:bg-[#DDD9CE]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isStreaming) {
                            onSelectThread(thread.id);
                            setMobileSidebarOpen(false);
                          }
                        }}
                        className="min-w-0 flex-1 px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-[#1E3A2F]"
                      >
                        <p className="truncate text-sm font-medium text-[#1C1C1A]">
                          {thread.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#61605A]">
                          {thread.pinned ? '고정 · ' : ''}
                          {formatKoreanDate(thread.updatedAt)} · {threadPersona.name}
                          {thread.topCategoryId
                            ? ` · ${getStressCategoryById(thread.topCategoryId).shortLabel}`
                            : ''}
                        </p>
                      </button>

                      <div className="mr-1 flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isStreaming) {
                              void onTogglePinThread(thread.id, !thread.pinned);
                            }
                          }}
                          aria-label={thread.pinned ? '상단 고정 해제' : '상단 고정'}
                          title={thread.pinned ? '고정 해제' : '상단 고정'}
                          className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[#DDD9CE] ${
                            thread.pinned ? 'text-[#1E3A2F]' : 'text-[#61605A]'
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!isStreaming) handleStartRename(thread);
                          }}
                          aria-label="대화 제목 수정"
                          title="제목 수정"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#61605A] transition-colors hover:bg-[#DDD9CE] hover:text-[#1C1C1A]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!isStreaming) void onDeleteThread(thread.id);
                          }}
                          aria-label={`${thread.title} 대화 삭제`}
                          title="삭제"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#61605A] transition-colors hover:bg-[#DDD9CE] hover:text-[#1C1C1A]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] max-w-[1440px] overflow-hidden border-x border-[#E4E1D8]/70 bg-[#F9F8F5]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-76 shrink-0 border-r border-[#E4E1D8] bg-[#F4F2EC]/65 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-[#1C1C1A]/40 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <aside
            className="relative h-full w-80 max-w-[85vw] bg-[#F9F8F5] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E4E1D8] px-5 py-4">
              <span className="font-serif text-base font-bold text-[#1C1C1A]">상담 기록</span>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label="목록 닫기"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#61605A] hover:bg-[#EAE7DF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="h-[calc(100%-3.75rem)]">{sidebarContent}</div>
          </aside>
        </div>
      )}

      {/* Main Sanctuary Thread Column */}
      <section className="flex min-w-0 flex-1 flex-col">
        {/* Contextual Workspace Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#E4E1D8] bg-[#F9F8F5] px-4 py-3.5 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="상담사 및 대화 목록 열기"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E4E1D8] text-[#1C1C1A] transition-colors hover:bg-[#F2F0EA] lg:hidden"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2 truncate">
                <h1 className="font-serif text-base sm:text-lg font-bold text-[#1C1C1A] truncate">
                  {persona.name}
                </h1>
                <span className="text-xs text-[#61605A] truncate">
                  · {persona.role}
                </span>
              </div>
              <div className="hidden sm:flex items-center gap-2 text-xs text-[#61605A] truncate">
                <span className="truncate">
                  {topStressMeta
                    ? `맞춤 상담 반영 중 · 주요 부담: ${topStressMeta.label}`
                    : persona.voiceStyle}
                </span>
                {topStressMeta && (
                  <button
                    type="button"
                    onClick={onOpenAnalytics}
                    className="shrink-0 font-medium text-[#1E3A2F] underline underline-offset-4 hover:text-[#162C23]"
                  >
                    분석 보기
                  </button>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!hasUserMessages || isGeneratingLetter || isStreaming}
            onClick={() => void handleComposeLetter()}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D8D4C9] bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1C1C1A] transition-colors hover:bg-[#F2F0EA] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Mail className="h-4 w-4 text-[#1E3A2F]" strokeWidth={1.75} />
            {isGeneratingLetter ? '편지를 적는 중…' : '오늘의 편지 쓰기'}
          </button>
        </div>

        {/* Scrollable Conversation Area */}
        <div className="flex-1 overflow-y-auto sanctuary-scroll px-4 py-6 sm:px-8 sm:py-8">
          {!activeThread ? (
            <div className="mx-auto max-w-md py-20 text-center">
              <p className="font-serif text-lg text-[#1C1C1A]">
                선택된 상담 대화가 없습니다
              </p>
              <p className="mt-2 text-sm text-[#61605A]">
                검색어를 지우거나 새로운 상담을 시작해 보세요.
              </p>
              <button
                type="button"
                onClick={() => void onCreateThread('empathy')}
                className="mt-6 rounded-lg bg-[#1E3A2F] px-5 py-2.5 text-sm font-medium text-[#F9F8F5] hover:bg-[#162C23]"
              >
                새 상담 시작하기
              </button>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl">
              {/* Editorial Welcome Masthead (shown before first user turn) */}
              {!hasUserMessages && (
                <div className="mb-8 grid grid-cols-1 items-stretch gap-6 border-b border-[#E4E1D8] pb-8 md:grid-cols-12">
                  <div className="flex flex-col justify-between md:col-span-6">
                    <div>
                      <p className="text-xs text-[#61605A]">
                        교사를 위한 저녁 상담실 · {persona.role}
                      </p>
                      <h2 className="mt-3 font-serif text-2xl sm:text-[28px] font-bold leading-[1.35] text-[#1C1C1A]">
                        오늘 하루, 교실에서 다하지 못한 마음을 이곳에 내려놓으세요
                      </h2>
                      <p className="mt-3 text-sm leading-[1.75] text-[#52514C]">
                        {persona.shortDesc}
                      </p>
                    </div>
                    <p className="mt-5 text-xs text-[#61605A]">
                      편한 문장 하나를 고르거나 아래 입력창에 바로 이야기를 시작해 보세요.
                    </p>
                  </div>
                  <div className="md:col-span-6">
                    <EditorialImage
                      src={ASSETS.sanctuaryDusk}
                      alt="해 질 녘 고요한 교실 창가 책상 위에 놓인 따뜻한 보리차 한 잔과 노트"
                      aspectClass="aspect-[16/10] md:h-full md:aspect-auto min-h-[190px]"
                      className="h-full"
                    />
                  </div>
                </div>
              )}

              {/* Message Thread */}
              <div className="space-y-6" aria-live="polite">
                {activeThread.messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const isCurrentlyStreaming = msg.id === streamingMessageId;
                  const isSaved = savedQuoteTexts.has(msg.text);
                  const paragraphs = msg.text
                    .split(/\n{2,}/)
                    .map((p) => p.trim())
                    .filter(Boolean);

                  return (
                    <article
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`w-full ${
                          isUser
                            ? 'max-w-[85%] sm:max-w-[78%] rounded-xl border border-[#1E3A2F]/15 bg-[#EDF2EF] px-5 py-4'
                            : 'max-w-[96%] sm:max-w-[88%] rounded-xl border border-[#E4E1D8] bg-white px-6 py-5'
                        }`}
                      >
                        <div className="mb-2.5 flex items-center justify-between gap-4 text-xs text-[#61605A]">
                          <span>
                            <strong className="font-medium text-[#1C1C1A]">
                              {isUser ? '선생님' : persona.name}
                            </strong>
                            {' · '}
                            <time className="tabular-nums">
                              {formatKoreanTime(msg.createdAt)}
                            </time>
                          </span>

                          {!isUser && !isCurrentlyStreaming && msg.text.trim().length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                void onSaveQuote(msg.text, persona.name, activeThread.title)
                              }
                              className={`inline-flex items-center gap-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                                isSaved
                                  ? 'font-medium text-[#1E3A2F]'
                                  : 'text-[#61605A] hover:text-[#1C1C1A]'
                              }`}
                            >
                              {isSaved ? (
                                <>
                                  <BookmarkCheck className="h-3.5 w-3.5" />
                                  서랍에 보관됨
                                </>
                              ) : (
                                <>
                                  <Bookmark className="h-3.5 w-3.5" />
                                  서랍에 간직하기
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        {msg.text.trim().length === 0 && isCurrentlyStreaming ? (
                          <p className="text-sm text-[#61605A]">
                            선생님의 마음을 천천히 헤아려 답장을 적고 있어요…
                          </p>
                        ) : (
                          <div className="space-y-3.5 text-[15.5px] leading-[1.82] text-[#1C1C1A]">
                            {paragraphs.map((p, idx) => (
                              <p key={idx} className="whitespace-pre-line">
                                {p}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Situation Starter Prompts (shown when empty) */}
              {!hasUserMessages && (
                <div className="mt-7">
                  <p className="mb-3 text-xs font-medium text-[#61605A]">
                    이런 이야기로 시작해 보실 수 있어요
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {STARTER_PROMPTS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        disabled={isStreaming}
                        onClick={() => void sendMessage(item.prompt)}
                        className="group rounded-xl border border-[#E4E1D8] bg-[#FDFCFA] p-4 text-left transition-colors duration-150 hover:border-[#1E3A2F]/40 hover:bg-white focus-visible:outline-2 focus-visible:outline-[#1E3A2F]"
                      >
                        <span className="block text-xs text-[#61605A]">
                          {item.context}
                        </span>
                        <span className="mt-1.5 block text-sm leading-relaxed text-[#1C1C1A] group-hover:text-[#1E3A2F]">
                          “{item.prompt}”
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Inline Error State */}
              {errorMsg && (
                <div
                  role="alert"
                  className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B91C1C]/25 bg-[#FEF2F2] px-4 py-3.5 text-sm text-[#7F1D1D]"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
                    <span>{errorMsg}</span>
                  </div>
                  {lastFailedPrompt && (
                    <button
                      type="button"
                      onClick={() => void sendMessage(lastFailedPrompt)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#B91C1C]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#7F1D1D] transition-colors hover:bg-[#FEE2E2] whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      다시 시도
                    </button>
                  )}
                </div>
              )}

              <div ref={scrollEndRef} className="h-4" />
            </div>
          )}
        </div>

        {/* Bottom Message Composer */}
        <div className="border-t border-[#E4E1D8] bg-[#F9F8F5] px-4 py-4 sm:px-8">
          <div className="mx-auto max-w-3xl">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(inputValue);
              }}
              className="flex items-end gap-3 rounded-xl border border-[#D8D4C9] bg-white p-2.5 transition-colors focus-within:border-[#1E3A2F]"
            >
              <textarea
                ref={textareaRef}
                rows={1}
                disabled={!activeThread}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="오늘 학교에서 있었던 일이나 지금 느끼는 감정을 편하게 적어 주세요…"
                aria-label="상담 메시지 입력"
                className="max-h-40 min-h-[44px] flex-1 resize-none bg-transparent px-2.5 py-2.5 text-[15px] leading-relaxed text-[#1C1C1A] placeholder:text-[#8E8C84] focus:outline-none disabled:opacity-50"
              />
              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStopStreaming}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#D8D4C9] bg-[#F2F0EA] px-4 text-sm font-medium text-[#1C1C1A] transition-colors hover:bg-[#E4E1D8] whitespace-nowrap shrink-0"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  멈추기
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!activeThread || !inputValue.trim()}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1E3A2F] px-4 text-sm font-medium text-[#F9F8F5] transition-colors hover:bg-[#162C23] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <SendHorizontal className="h-4 w-4" />
                  전하기
                </button>
              )}
            </form>

            <p className="mt-2.5 text-center text-[11.5px] text-[#61605A]">
              대화 기록은 백엔드 서버 데이터베이스에 자동 저장됩니다 · 위기 시 교육활동 보호센터 1395 · 자살예방 상담전화 109
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
