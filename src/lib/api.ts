import type { PersonaId } from '../shared/personas';
import type { StressCategoryId } from '../shared/stressCategories';
import type {
  AnalyticsOverview,
  ArchiveEntry,
  ChatMessage,
  ChatThread,
  ComfortLetterEntry,
  DataSummary,
  MoodCheckEntry,
  PersonalizedInsightReport,
  SavedQuoteEntry,
} from '../types/counseling';

async function parseJsonResponse<T>(response: Response, fallbackError: string): Promise<T> {
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    if (!response.ok) throw new Error(fallbackError);
  }
  if (!response.ok) {
    const errObj = data as { error?: string } | null;
    throw new Error(errObj?.error ?? fallbackError);
  }
  return data as T;
}

export async function fetchThreads(params?: {
  q?: string;
  personaId?: string;
}): Promise<ChatThread[]> {
  const search = new URLSearchParams();
  if (params?.q?.trim()) search.set('q', params.q.trim());
  if (params?.personaId) search.set('personaId', params.personaId);
  const qs = search.toString();
  const response = await fetch(`/api/threads${qs ? `?${qs}` : ''}`);
  const data = await parseJsonResponse<{ threads: ChatThread[] }>(
    response,
    '상담 목록을 불러오지 못했습니다.',
  );
  return data.threads;
}

export async function createThreadApi(personaId: PersonaId = 'empathy'): Promise<ChatThread> {
  const response = await fetch('/api/threads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ personaId }),
  });
  const data = await parseJsonResponse<{ thread: ChatThread }>(
    response,
    '새 상담을 시작하지 못했습니다.',
  );
  return data.thread;
}

export async function updateThreadApi(
  threadId: string,
  patch: { title?: string; pinned?: boolean; personaId?: PersonaId },
): Promise<ChatThread> {
  const response = await fetch(`/api/threads/${encodeURIComponent(threadId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await parseJsonResponse<{ thread: ChatThread }>(
    response,
    '대화 정보를 수정하지 못했습니다.',
  );
  return data.thread;
}

export async function deleteThreadApi(threadId: string): Promise<void> {
  const response = await fetch(`/api/threads/${encodeURIComponent(threadId)}`, {
    method: 'DELETE',
  });
  await parseJsonResponse<{ ok: boolean }>(response, '상담 대화를 삭제하지 못했습니다.');
}

export async function streamCounselingReply(params: {
  threadId: string;
  message: string;
  onMeta?: (meta: { userMessage: ChatMessage; threadTitle: string }) => void;
  onChunk: (chunkText: string) => void;
  onSavedAssistant?: (
    assistantMessage: ChatMessage,
    stressCategoryId: StressCategoryId | null,
  ) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      threadId: params.threadId,
      message: params.message,
    }),
    signal: params.signal,
  });

  if (!response.ok) {
    let errorMsg = '상담 답변을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
    try {
      const data = (await response.json()) as { error?: string };
      if (data.error) errorMsg = data.error;
    } catch {
      // keep fallback
    }
    throw new Error(errorMsg);
  }

  if (!response.body) {
    throw new Error('응답 스트림을 열 수 없습니다.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';

    for (const rawEvent of events) {
      const lines = rawEvent.split('\n');
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const payload = line.slice(6).trim();
        if (payload === '[DONE]') {
          return fullText;
        }
        try {
          const parsed = JSON.parse(payload) as {
            meta?: { userMessage: ChatMessage; threadTitle: string };
            text?: string;
            savedAssistantMessage?: ChatMessage;
            stressCategoryId?: StressCategoryId | null;
            error?: string;
          };
          if (parsed.error) {
            throw new Error(parsed.error);
          }
          if (parsed.meta) {
            params.onMeta?.(parsed.meta);
          }
          if (parsed.text) {
            fullText += parsed.text;
            params.onChunk(parsed.text);
          }
          if (parsed.savedAssistantMessage) {
            params.onSavedAssistant?.(
              parsed.savedAssistantMessage,
              parsed.stressCategoryId ?? null,
            );
          }
        } catch (err) {
          if (err instanceof Error && err.message !== 'Unexpected end of JSON input') {
            throw err;
          }
        }
      }
    }
  }

  return fullText;
}

export async function generateComfortLetter(threadId: string): Promise<ComfortLetterEntry> {
  const response = await fetch('/api/letter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ threadId }),
  });
  const data = await parseJsonResponse<{ letter: ComfortLetterEntry }>(
    response,
    '위로 편지를 작성하지 못했습니다.',
  );
  return data.letter;
}

export async function fetchArchive(params?: {
  type?: string;
  q?: string;
}): Promise<ArchiveEntry[]> {
  const search = new URLSearchParams();
  if (params?.type && params.type !== 'all') search.set('type', params.type);
  if (params?.q?.trim()) search.set('q', params.q.trim());
  const qs = search.toString();
  const response = await fetch(`/api/archive${qs ? `?${qs}` : ''}`);
  const data = await parseJsonResponse<{ entries: ArchiveEntry[] }>(
    response,
    '위로 서랍 기록을 불러오지 못했습니다.',
  );
  return data.entries;
}

export async function toggleSavedQuoteApi(params: {
  text: string;
  personaName: string;
  threadTitle: string;
}): Promise<{ action: 'saved' | 'removed'; entry?: SavedQuoteEntry; removedId?: string }> {
  const response = await fetch('/api/archive/quotes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<{
    action: 'saved' | 'removed';
    entry?: SavedQuoteEntry;
    removedId?: string;
  }>(response, '문장을 서랍에 저장하지 못했습니다.');
}

export async function deleteArchiveEntryApi(entryId: string): Promise<void> {
  const response = await fetch(`/api/archive/${encodeURIComponent(entryId)}`, {
    method: 'DELETE',
  });
  await parseJsonResponse<{ ok: boolean }>(response, '기록을 삭제하지 못했습니다.');
}

export async function createMoodCheckInApi(params: {
  moodId: string;
  moodLabel: string;
  note: string;
}): Promise<MoodCheckEntry> {
  const response = await fetch('/api/comfort-note', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonResponse<{ entry: MoodCheckEntry }>(
    response,
    '위로 문장을 불러오지 못했습니다.',
  );
  return data.entry;
}

export async function fetchDataSummary(): Promise<DataSummary> {
  const response = await fetch('/api/data/summary');
  const data = await parseJsonResponse<{ summary: DataSummary }>(
    response,
    '데이터 현황을 불러오지 못했습니다.',
  );
  return data.summary;
}

export async function importBackupApi(payload: {
  threads?: unknown[];
  archive?: unknown[];
}): Promise<{ importedThreads: number; importedArchive: number }> {
  const response = await fetch('/api/data/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ importedThreads: number; importedArchive: number }>(
    response,
    '백업 파일을 불러오지 못했습니다.',
  );
}

export async function clearAllDataApi(): Promise<ChatThread> {
  const response = await fetch('/api/data/all', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: 'DELETE_ALL' }),
  });
  const data = await parseJsonResponse<{ ok: boolean; thread: ChatThread }>(
    response,
    '전체 기록을 초기화하지 못했습니다.',
  );
  return data.thread;
}

// ---------------------------------------------------------------------------
// Stress Analytics APIs
// ---------------------------------------------------------------------------
export async function fetchAnalyticsOverview(): Promise<AnalyticsOverview> {
  const response = await fetch('/api/analytics');
  const data = await parseJsonResponse<{ overview: AnalyticsOverview }>(
    response,
    '스트레스 분석 데이터를 불러오지 못했습니다.',
  );
  return data.overview;
}

export async function analyzeAllConversationsApi(): Promise<{
  analyzedCount: number;
  overview: AnalyticsOverview;
}> {
  const response = await fetch('/api/analytics/analyze-all', {
    method: 'POST',
  });
  return parseJsonResponse<{ analyzedCount: number; overview: AnalyticsOverview }>(
    response,
    '대화 기록을 분석하지 못했습니다.',
  );
}

export async function generatePersonalizedReportApi(): Promise<{
  report: PersonalizedInsightReport;
  overview: AnalyticsOverview;
}> {
  const response = await fetch('/api/analytics/report', {
    method: 'POST',
  });
  return parseJsonResponse<{
    report: PersonalizedInsightReport;
    overview: AnalyticsOverview;
  }>(response, '맞춤 마음 패턴 리포트를 생성하지 못했습니다.');
}

export async function updatePersonalizationSettingApi(
  personalizationEnabled: boolean,
): Promise<AnalyticsOverview> {
  const response = await fetch('/api/analytics/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ personalizationEnabled }),
  });
  const data = await parseJsonResponse<{ overview: AnalyticsOverview }>(
    response,
    '맞춤 상담 설정을 변경하지 못했습니다.',
  );
  return data.overview;
}

export async function updateStressRecordCategoryApi(
  recordId: string,
  categoryId: StressCategoryId,
): Promise<AnalyticsOverview> {
  const response = await fetch(`/api/analytics/records/${encodeURIComponent(recordId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ categoryId }),
  });
  const data = await parseJsonResponse<{ overview: AnalyticsOverview }>(
    response,
    '분류를 수정하지 못했습니다.',
  );
  return data.overview;
}

export async function deleteStressRecordApi(
  recordId: string,
): Promise<AnalyticsOverview> {
  const response = await fetch(`/api/analytics/records/${encodeURIComponent(recordId)}`, {
    method: 'DELETE',
  });
  const data = await parseJsonResponse<{ ok: boolean; overview: AnalyticsOverview }>(
    response,
    '분석 기록을 삭제하지 못했습니다.',
  );
  return data.overview;
}
