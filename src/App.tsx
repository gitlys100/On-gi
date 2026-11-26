import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import type { PersonaId } from './shared/personas';
import type { StressCategoryId } from './shared/stressCategories';
import {
  analyzeAllConversationsApi,
  clearAllDataApi,
  createThreadApi,
  deleteArchiveEntryApi,
  deleteStressRecordApi,
  deleteThreadApi,
  fetchAnalyticsOverview,
  fetchArchive,
  fetchDataSummary,
  fetchThreads,
  generatePersonalizedReportApi,
  importBackupApi,
  toggleSavedQuoteApi,
  updatePersonalizationSettingApi,
  updateStressRecordCategoryApi,
  updateThreadApi,
} from './lib/api';
import { clearLegacyLocalBackup, readLegacyLocalBackup } from './lib/storage';
import type {
  AnalyticsOverview,
  AppSection,
  ArchiveEntry,
  ChatThread,
  ComfortLetterEntry,
  DataSummary,
  MoodCheckEntry,
} from './types/counseling';
import { TopBar } from './components/TopBar';
import { CounselingRoom } from './components/CounselingRoom';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { BreathingStudio } from './components/BreathingStudio';
import { ComfortDrawer } from './components/ComfortDrawer';
import { GuideSection } from './components/GuideSection';
import { LetterModal } from './components/LetterModal';

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('counseling');

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>('');
  const [archive, setArchive] = useState<ArchiveEntry[]>([]);
  const [summary, setSummary] = useState<DataSummary | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [activeLetter, setActiveLetter] = useState<ComfortLetterEntry | null>(null);
  const [prefillPrompt, setPrefillPrompt] = useState<string | null>(null);

  const [threadSearchQuery, setThreadSearchQuery] = useState('');
  const [isSearchingThreads, setIsSearchingThreads] = useState(false);

  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const hasBootstrappedRef = useRef(false);

  const refreshSummaryAndAnalytics = useCallback(async () => {
    try {
      const [nextSummary, nextAnalytics] = await Promise.all([
        fetchDataSummary(),
        fetchAnalyticsOverview(),
      ]);
      setSummary(nextSummary);
      setAnalytics(nextAnalytics);
    } catch {
      // keep previous state quietly
    }
  }, []);

  const bootstrapFromServer = useCallback(async () => {
    setIsBootstrapping(true);
    setBootstrapError(null);
    try {
      const legacy = readLegacyLocalBackup();
      if (legacy) {
        await importBackupApi(legacy);
        clearLegacyLocalBackup();
      }

      let [loadedThreads, loadedArchive, loadedSummary, loadedAnalytics] =
        await Promise.all([
          fetchThreads(),
          fetchArchive(),
          fetchDataSummary(),
          fetchAnalyticsOverview(),
        ]);

      if (loadedThreads.length === 0) {
        const firstThread = await createThreadApi('empathy');
        loadedThreads = [firstThread];
        loadedSummary = await fetchDataSummary();
      }

      setThreads(loadedThreads);
      setActiveThreadId((prev) =>
        loadedThreads.some((t) => t.id === prev) ? prev : loadedThreads[0].id,
      );
      setArchive(loadedArchive);
      setSummary(loadedSummary);
      setAnalytics(loadedAnalytics);
      hasBootstrappedRef.current = true;
    } catch (err) {
      setBootstrapError(
        err instanceof Error
          ? err.message
          : '백엔드 서버에서 상담 데이터를 불러오지 못했습니다.',
      );
    } finally {
      setIsBootstrapping(false);
    }
  }, []);

  useEffect(() => {
    void bootstrapFromServer();
  }, [bootstrapFromServer]);

  const prevSearchRef = useRef('');

  useEffect(() => {
    if (!hasBootstrappedRef.current) return;
    if (prevSearchRef.current === threadSearchQuery) return;
    prevSearchRef.current = threadSearchQuery;

    const handle = window.setTimeout(async () => {
      setIsSearchingThreads(true);
      try {
        const filtered = await fetchThreads({ q: threadSearchQuery });
        setThreads(filtered);
        setActiveThreadId((prev) =>
          filtered.some((t) => t.id === prev) ? prev : (filtered[0]?.id ?? ''),
        );
      } catch {
        // keep current threads on transient search failure
      } finally {
        setIsSearchingThreads(false);
      }
    }, 200);

    return () => window.clearTimeout(handle);
  }, [threadSearchQuery]);

  const validActiveThreadId = useMemo(() => {
    if (threads.some((t) => t.id === activeThreadId)) {
      return activeThreadId;
    }
    return threads[0]?.id ?? '';
  }, [threads, activeThreadId]);

  const savedQuoteTexts = useMemo(() => {
    const set = new Set<string>();
    for (const item of archive) {
      if (item.type === 'quote') {
        set.add(item.text);
      }
    }
    return set;
  }, [archive]);

  const handleCreateThread = async (personaId: PersonaId = 'empathy') => {
    const fresh = await createThreadApi(personaId);
    setThreadSearchQuery('');
    const refreshed = await fetchThreads();
    setThreads(refreshed.length > 0 ? refreshed : [fresh]);
    setActiveThreadId(fresh.id);
    setActiveSection('counseling');
    void refreshSummaryAndAnalytics();
  };

  const handleStartFocusedCounseling = async (promptText: string) => {
    const current = threads.find((t) => t.id === validActiveThreadId);
    const fresh = await createThreadApi(current?.personaId ?? 'empathy');
    setThreadSearchQuery('');
    const refreshed = await fetchThreads();
    setThreads(refreshed.length > 0 ? refreshed : [fresh]);
    setActiveThreadId(fresh.id);
    setPrefillPrompt(promptText);
    setActiveSection('counseling');
    void refreshSummaryAndAnalytics();
  };

  const handleSwitchPersonaOnEmptyThread = async (
    threadId: string,
    personaId: PersonaId,
  ) => {
    const updated = await updateThreadApi(threadId, { personaId });
    setThreads((prev) => prev.map((t) => (t.id === threadId ? updated : t)));
  };

  const handleRenameThread = async (threadId: string, title: string) => {
    const updated = await updateThreadApi(threadId, { title });
    setThreads((prev) => prev.map((t) => (t.id === threadId ? updated : t)));
  };

  const handleTogglePinThread = async (threadId: string, pinned: boolean) => {
    await updateThreadApi(threadId, { pinned });
    const refreshed = await fetchThreads({ q: threadSearchQuery });
    setThreads(refreshed);
  };

  const handleDeleteThread = async (threadId: string) => {
    await deleteThreadApi(threadId);
    const remaining = await fetchThreads({ q: threadSearchQuery });
    if (remaining.length === 0 && !threadSearchQuery.trim()) {
      const fresh = await createThreadApi('empathy');
      setThreads([fresh]);
      setActiveThreadId(fresh.id);
    } else {
      setThreads(remaining);
      if (threadId === validActiveThreadId) {
        setActiveThreadId(remaining[0]?.id ?? '');
      }
    }
    void refreshSummaryAndAnalytics();
  };

  const handleUpdateThreadLocal = (
    threadId: string,
    updater: (prev: ChatThread) => ChatThread,
  ) => {
    setThreads((prev) => prev.map((t) => (t.id === threadId ? updater(t) : t)));
  };

  const handleSaveQuote = async (
    text: string,
    personaName: string,
    threadTitle: string,
  ) => {
    const result = await toggleSavedQuoteApi({ text, personaName, threadTitle });
    if (result.action === 'removed' && result.removedId) {
      setArchive((prev) => prev.filter((e) => e.id !== result.removedId));
    } else if (result.action === 'saved' && result.entry) {
      setArchive((prev) => [result.entry!, ...prev]);
    }
    void refreshSummaryAndAnalytics();
  };

  const handleSaveLetter = (letter: ComfortLetterEntry) => {
    setArchive((prev) => [letter, ...prev]);
    setActiveLetter(letter);
    void refreshSummaryAndAnalytics();
  };

  const handleAddMoodEntry = (entry: MoodCheckEntry) => {
    setArchive((prev) => [entry, ...prev]);
    void refreshSummaryAndAnalytics();
  };

  const handleDeleteArchiveEntry = async (id: string) => {
    await deleteArchiveEntryApi(id);
    setArchive((prev) => prev.filter((e) => e.id !== id));
    void refreshSummaryAndAnalytics();
  };

  const handleImportBackup = async (payload: {
    threads?: unknown[];
    archive?: unknown[];
  }) => {
    const result = await importBackupApi(payload);
    setThreadSearchQuery('');
    const [reloadedThreads, reloadedArchive, reloadedSummary, reloadedAnalytics] =
      await Promise.all([
        fetchThreads(),
        fetchArchive(),
        fetchDataSummary(),
        fetchAnalyticsOverview(),
      ]);
    setThreads(reloadedThreads);
    if (
      reloadedThreads.length > 0 &&
      !reloadedThreads.some((t) => t.id === activeThreadId)
    ) {
      setActiveThreadId(reloadedThreads[0].id);
    }
    setArchive(reloadedArchive);
    setSummary(reloadedSummary);
    setAnalytics(reloadedAnalytics);
    return result;
  };

  const handleClearAllData = async () => {
    const freshThread = await clearAllDataApi();
    setThreadSearchQuery('');
    setThreads([freshThread]);
    setActiveThreadId(freshThread.id);
    setArchive([]);
    setActiveLetter(null);
    await refreshSummaryAndAnalytics();
  };

  // Analytics handlers
  const handleAnalyzeAll = async (): Promise<number> => {
    const res = await analyzeAllConversationsApi();
    setAnalytics(res.overview);
    const refreshedThreads = await fetchThreads({ q: threadSearchQuery });
    setThreads(refreshedThreads);
    return res.analyzedCount;
  };

  const handleGenerateReport = async (): Promise<void> => {
    const res = await generatePersonalizedReportApi();
    setAnalytics(res.overview);
  };

  const handleTogglePersonalization = async (enabled: boolean): Promise<void> => {
    const next = await updatePersonalizationSettingApi(enabled);
    setAnalytics(next);
  };

  const handleChangeRecordCategory = async (
    recordId: string,
    categoryId: StressCategoryId,
  ): Promise<void> => {
    const next = await updateStressRecordCategoryApi(recordId, categoryId);
    setAnalytics(next);
    const refreshedThreads = await fetchThreads({ q: threadSearchQuery });
    setThreads(refreshedThreads);
  };

  const handleDeleteStressRecord = async (recordId: string): Promise<void> => {
    const next = await deleteStressRecordApi(recordId);
    setAnalytics(next);
    const refreshedThreads = await fetchThreads({ q: threadSearchQuery });
    setThreads(refreshedThreads);
  };

  const handleOpenThreadFromAnalytics = (threadId: string) => {
    setActiveThreadId(threadId);
    setActiveSection('counseling');
  };

  return (
    <div className="min-h-screen bg-[#F9F8F5] text-[#1C1C1A]">
      <TopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onStartNewCounseling={() => {
          const current = threads.find((t) => t.id === validActiveThreadId);
          void handleCreateThread(current?.personaId ?? 'empathy');
        }}
      />

      {isBootstrapping ? (
        <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl flex-col items-center justify-center px-6 text-center">
          <p className="font-serif text-xl text-[#1C1C1A]">
            선생님의 상담 기록을 불러오고 있습니다…
          </p>
          <p className="mt-2 text-sm text-[#61605A]">잠시만 기다려 주세요.</p>
        </main>
      ) : bootstrapError ? (
        <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-xl flex-col items-center justify-center px-6 text-center">
          <AlertCircle className="h-8 w-8 text-[#B91C1C]" strokeWidth={1.6} />
          <h1 className="mt-4 font-serif text-2xl font-bold text-[#1C1C1A]">
            서버와 연결하지 못했습니다
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#52514C]">
            {bootstrapError}
          </p>
          <button
            type="button"
            onClick={() => void bootstrapFromServer()}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#1E3A2F] px-5 py-2.5 text-sm font-medium text-[#F9F8F5] transition-colors hover:bg-[#162C23]"
          >
            <RotateCcw className="h-4 w-4" />
            다시 불러오기
          </button>
        </main>
      ) : (
        <>
          {activeSection === 'counseling' && (
            <CounselingRoom
              threads={threads}
              activeThreadId={validActiveThreadId}
              analytics={analytics}
              prefillPrompt={prefillPrompt}
              searchQuery={threadSearchQuery}
              isSearching={isSearchingThreads}
              savedQuoteTexts={savedQuoteTexts}
              onConsumePrefill={() => setPrefillPrompt(null)}
              onSearchQueryChange={setThreadSearchQuery}
              onSelectThread={setActiveThreadId}
              onCreateThread={handleCreateThread}
              onSwitchPersonaOnEmptyThread={handleSwitchPersonaOnEmptyThread}
              onRenameThread={handleRenameThread}
              onTogglePinThread={handleTogglePinThread}
              onDeleteThread={handleDeleteThread}
              onUpdateThreadLocal={handleUpdateThreadLocal}
              onRefreshSummaryAndAnalytics={refreshSummaryAndAnalytics}
              onSaveQuote={handleSaveQuote}
              onSaveLetter={handleSaveLetter}
              onOpenAnalytics={() => setActiveSection('analytics')}
            />
          )}

          {activeSection === 'analytics' && (
            <AnalyticsDashboard
              overview={analytics}
              onAnalyzeAll={handleAnalyzeAll}
              onGenerateReport={handleGenerateReport}
              onTogglePersonalization={handleTogglePersonalization}
              onChangeRecordCategory={handleChangeRecordCategory}
              onDeleteRecord={handleDeleteStressRecord}
              onOpenThread={handleOpenThreadFromAnalytics}
              onStartFocusedCounseling={handleStartFocusedCounseling}
              onGoToCounseling={() => setActiveSection('counseling')}
            />
          )}

          {activeSection === 'breathing' && <BreathingStudio />}

          {activeSection === 'drawer' && (
            <ComfortDrawer
              entries={archive}
              summary={summary}
              onAddMoodEntry={handleAddMoodEntry}
              onDeleteEntry={handleDeleteArchiveEntry}
              onOpenLetter={setActiveLetter}
              onGoToCounseling={() => setActiveSection('counseling')}
              onImportBackup={handleImportBackup}
              onClearAllData={handleClearAllData}
            />
          )}

          {activeSection === 'guide' && (
            <GuideSection onStartWithPersona={(id) => void handleCreateThread(id)} />
          )}
        </>
      )}

      <LetterModal
        letter={activeLetter}
        onClose={() => setActiveLetter(null)}
        onOpenDrawer={
          activeSection !== 'drawer'
            ? () => setActiveSection('drawer')
            : undefined
        }
      />
    </div>
  );
}
