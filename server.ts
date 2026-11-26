import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { getPersonaById } from './src/shared/personas.ts';
import {
  getStressCategoryById,
  isStressCategoryId,
  STRESS_CATEGORIES,
  type StressCategoryId,
} from './src/shared/stressCategories.ts';
import {
  appendMessage,
  buildPersonalizedCounselingPrompt,
  clearAllData,
  createThread,
  deleteArchiveEntry,
  deleteMessageById,
  deleteStressRecord,
  deleteThread,
  exportAllData,
  getAnalyticsOverview,
  getDataSummary,
  getThreadById,
  importBackupData,
  insertComfortLetter,
  insertMoodEntry,
  listArchiveEntries,
  listThreads,
  listUnanalyzedUserMessages,
  saveLatestPersonalizedReport,
  setPersonalizationEnabled,
  toggleSavedQuote,
  updateStressRecordCategory,
  updateThread,
  upsertStressAnalysis,
} from './server/db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function classifyGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);

  if (rawMessage === 'GEMINI_API_KEY_MISSING') {
    return {
      status: 500,
      message: 'API 키가 설정되지 않았습니다. Settings > Secrets 패널에서 GEMINI_API_KEY를 확인해 주세요.',
    };
  }
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('403') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API 키 인증에 실패했습니다. Settings > Secrets 패널에서 API 키를 확인해 주세요.',
    };
  }
  if (rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: '요청이 잠시 몰려 응답이 지연되고 있습니다. 잠시 숨을 고른 뒤 다시 시도해 주세요.',
    };
  }
  if (rawMessage.includes('404') || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: '요청한 상담 모델을 찾을 수 없습니다. 잠시 후 다시 시도해 주세요.',
    };
  }
  return {
    status: 500,
    message: '상담 답변을 불러오는 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
  };
}

interface HistoryTurn {
  role: 'user' | 'model';
  text: string;
}

function normalizeGeminiHistory(items: HistoryTurn[]): HistoryTurn[] {
  const recent = items.filter((i) => i.text.trim().length > 0).slice(-30);
  const firstUserIdx = recent.findIndex((i) => i.role === 'user');
  if (firstUserIdx === -1) return [];

  const normalized: HistoryTurn[] = [];
  for (const item of recent.slice(firstUserIdx)) {
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === item.role) {
      prev.text = `${prev.text}\n\n${item.text}`;
    } else {
      normalized.push({ role: item.role, text: item.text });
    }
  }
  if (normalized.length > 0 && normalized[normalized.length - 1].role === 'user') {
    normalized.pop();
  }
  return normalized;
}

const CATEGORY_GUIDE_TEXT = STRESS_CATEGORIES.map(
  (c) => `- ${c.id} (${c.label}): ${c.description}`,
).join('\n');

interface StressClassificationResult {
  categoryId: StressCategoryId;
  secondaryCategoryId: StressCategoryId | null;
  intensity: number;
  emotion: string;
  triggerSummary: string;
  carePoint: string;
}

async function classifyTeacherStressMessage(
  ai: GoogleGenAI,
  messageText: string,
): Promise<StressClassificationResult> {
  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite',
    contents: `다음은 교사가 상담실에 남긴 이야기입니다. 교사의 주요 스트레스 분야와 감정, 상담 시 배려해야 할 핵심 포인트를 정확히 분류해 주세요.\n\n[교사의 이야기]\n${messageText.slice(0, 2000)}`,
    config: {
      systemInstruction: `당신은 대한민국 교사 상담 데이터를 세심하게 분류하는 심리 분석 도우미입니다.
반드시 아래 6가지 categoryId 중 가장 핵심이 되는 하나를 선택하세요:
${CATEGORY_GUIDE_TEXT}

규칙:
- categoryId는 반드시 위 6개 ID(complaint, admin, teaching, guidance, colleague, burnout) 중 하나여야 합니다.
- secondaryCategoryId는 부차적인 스트레스 분야가 뚜렷할 때만 위 6개 중 다른 하나를 넣고, 없으면 "none"을 넣으세요.
- intensity는 1(가벼운 피로)부터 5(매우 높은 정서적 압박)까지의 정수입니다.
- emotion은 핵심 감정을 1개의 짧은 한국어 명사로 적으세요(예: 억울함, 자책감, 막막함, 피로감, 서운함, 불안감, 무력감).
- triggerSummary는 무엇이 선생님을 힘들게 했는지 따뜻한 존중이 담긴 1문장(50자 내외)으로 요약하세요.
- carePoint는 다음 상담에서 상담가가 이 선생님을 더 잘 위로하기 위해 기억할 배려 포인트 1문장(65자 내외)을 적으세요.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          categoryId: {
            type: Type.STRING,
            description: 'complaint | admin | teaching | guidance | colleague | burnout 중 하나',
          },
          secondaryCategoryId: {
            type: Type.STRING,
            description: '부차적 분야 ID 또는 none',
          },
          intensity: {
            type: Type.INTEGER,
            description: '1에서 5 사이의 스트레스 부담도 정수',
          },
          emotion: {
            type: Type.STRING,
            description: '핵심 감정 단어 하나',
          },
          triggerSummary: {
            type: Type.STRING,
            description: '스트레스 원인 1문장 요약',
          },
          carePoint: {
            type: Type.STRING,
            description: '향후 맞춤 상담을 위한 배려 포인트 1문장',
          },
        },
        required: [
          'categoryId',
          'secondaryCategoryId',
          'intensity',
          'emotion',
          'triggerSummary',
          'carePoint',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    categoryId?: string;
    secondaryCategoryId?: string;
    intensity?: number;
    emotion?: string;
    triggerSummary?: string;
    carePoint?: string;
  };

  const categoryId: StressCategoryId = isStressCategoryId(parsed.categoryId)
    ? parsed.categoryId
    : 'burnout';
  const secondaryCategoryId: StressCategoryId | null =
    isStressCategoryId(parsed.secondaryCategoryId) &&
    parsed.secondaryCategoryId !== categoryId
      ? parsed.secondaryCategoryId
      : null;

  const intensity =
    typeof parsed.intensity === 'number' && Number.isFinite(parsed.intensity)
      ? Math.min(5, Math.max(1, Math.round(parsed.intensity)))
      : 3;

  return {
    categoryId,
    secondaryCategoryId,
    intensity,
    emotion: (parsed.emotion ?? '피로감').trim().slice(0, 30) || '피로감',
    triggerSummary:
      (parsed.triggerSummary ?? messageText.slice(0, 60)).trim().slice(0, 140),
    carePoint:
      (parsed.carePoint ?? getStressCategoryById(categoryId).counselingFocus)
        .trim()
        .slice(0, 180),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storage: 'sqlite' });
  });

  // ---------------------------------------------------------------------------
  // Threads CRUD API
  // ---------------------------------------------------------------------------
  app.get('/api/threads', (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : undefined;
      const personaId =
        typeof req.query.personaId === 'string' ? req.query.personaId : undefined;
      const threads = listThreads({ q, personaId });
      res.json({ threads });
    } catch {
      res.status(500).json({ error: '상담 목록을 불러오지 못했습니다.' });
    }
  });

  app.post('/api/threads', (req, res) => {
    try {
      const body = req.body as { personaId?: unknown };
      const personaId = typeof body.personaId === 'string' ? body.personaId : 'empathy';
      const thread = createThread(personaId);
      res.status(201).json({ thread });
    } catch {
      res.status(500).json({ error: '새 상담을 시작하지 못했습니다.' });
    }
  });

  app.patch('/api/threads/:id', (req, res) => {
    try {
      const id = req.params.id;
      if (!id || id.length > 100) {
        res.status(400).json({ error: '올바르지 않은 대화 ID입니다.' });
        return;
      }
      const body = req.body as {
        title?: unknown;
        pinned?: unknown;
        personaId?: unknown;
      };
      const updated = updateThread(id, {
        title: typeof body.title === 'string' ? body.title : undefined,
        pinned: typeof body.pinned === 'boolean' ? body.pinned : undefined,
        personaId: typeof body.personaId === 'string' ? body.personaId : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: '해당 상담 대화를 찾을 수 없습니다.' });
        return;
      }
      res.json({ thread: updated });
    } catch {
      res.status(500).json({ error: '대화 정보를 수정하지 못했습니다.' });
    }
  });

  app.delete('/api/threads/:id', (req, res) => {
    try {
      const id = req.params.id;
      if (!id || id.length > 100) {
        res.status(400).json({ error: '올바르지 않은 대화 ID입니다.' });
        return;
      }
      const removed = deleteThread(id);
      if (!removed) {
        res.status(404).json({ error: '삭제할 상담 대화를 찾을 수 없습니다.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: '상담 대화를 삭제하지 못했습니다.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Server-Persisted Multi-Turn Streaming Counseling Chat (Personalized + Auto-Classified)
  // ---------------------------------------------------------------------------
  app.post('/api/chat', async (req, res) => {
    const body = req.body as {
      threadId?: unknown;
      message?: unknown;
    };

    const threadId = typeof body.threadId === 'string' ? body.threadId.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!threadId || threadId.length > 100) {
      res.status(400).json({ error: '상담 대화 정보를 찾을 수 없습니다.' });
      return;
    }
    if (!message || message.length > 4000) {
      res.status(400).json({ error: '전달할 이야기 내용을 1자 이상 4,000자 이하로 입력해 주세요.' });
      return;
    }

    const thread = getThreadById(threadId);
    if (!thread) {
      res.status(404).json({ error: '해당 상담 대화가 서버에 존재하지 않습니다.' });
      return;
    }

    const persona = getPersonaById(thread.personaId);
    const normalizedHistory = normalizeGeminiHistory(
      thread.messages.map((m) => ({ role: m.role, text: m.text })),
    );

    // Enrich systemInstruction with teacher's accumulated stress profile when enabled
    const personalizedContext = buildPersonalizedCounselingPrompt();
    const effectiveSystemInstruction = personalizedContext
      ? `${persona.systemInstruction}${personalizedContext}`
      : persona.systemInstruction;

    // Save teacher's message first in SQLite
    const savedUser = appendMessage(threadId, 'user', message, {
      autoTitleFromMessage: true,
    });

    let fullAssistantText = '';
    let clientDisconnected = false;

    req.on('close', () => {
      clientDisconnected = true;
    });

    try {
      const ai = createGeminiClient();
      const formattedHistory = normalizedHistory.map((item) => ({
        role: item.role,
        parts: [{ text: item.text }],
      }));

      // Start fast stress classification in parallel so it adds zero latency to chat streaming
      const classificationPromise = classifyTeacherStressMessage(ai, message)
        .then((classified) =>
          upsertStressAnalysis({
            threadId,
            messageId: savedUser.message.id,
            categoryId: classified.categoryId,
            secondaryCategoryId: classified.secondaryCategoryId,
            intensity: classified.intensity,
            emotion: classified.emotion,
            triggerSummary: classified.triggerSummary,
            carePoint: classified.carePoint,
            createdAt: savedUser.message.createdAt,
          }),
        )
        .catch(() => null);

      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        history: formattedHistory,
        config: {
          systemInstruction: effectiveSystemInstruction,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const stream = await chat.sendMessageStream({ message });

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      res.write(
        `data: ${JSON.stringify({
          meta: {
            userMessage: savedUser.message,
            threadTitle: savedUser.threadTitle,
          },
        })}\n\n`,
      );

      for await (const chunk of stream) {
        if (clientDisconnected) break;
        const text = chunk.text;
        if (text) {
          fullAssistantText += text;
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
        }
      }

      if (fullAssistantText.trim().length > 0) {
        const savedModel = appendMessage(threadId, 'model', fullAssistantText);
        const analysisRecord = await classificationPromise;
        if (!clientDisconnected) {
          res.write(
            `data: ${JSON.stringify({
              savedAssistantMessage: savedModel.message,
              stressCategoryId: analysisRecord?.categoryId ?? null,
            })}\n\n`,
          );
        }
      } else {
        await classificationPromise;
      }

      if (!clientDisconnected) {
        res.write('data: [DONE]\n\n');
        res.end();
      }
    } catch (err) {
      if (fullAssistantText.trim().length === 0) {
        deleteMessageById(savedUser.message.id);
      } else {
        appendMessage(threadId, 'model', fullAssistantText);
      }

      const mapped = classifyGeminiError(err);
      if (res.headersSent) {
        if (!clientDisconnected) {
          res.write(`data: ${JSON.stringify({ error: mapped.message })}\n\n`);
          res.end();
        }
      } else {
        res.status(mapped.status).json({ error: mapped.message });
      }
    }
  });

  // ---------------------------------------------------------------------------
  // Stress Analytics & Personalized Counseling Intelligence API
  // ---------------------------------------------------------------------------
  app.get('/api/analytics', (_req, res) => {
    try {
      const overview = getAnalyticsOverview();
      res.json({ overview });
    } catch {
      res.status(500).json({ error: '스트레스 분석 데이터를 불러오지 못했습니다.' });
    }
  });

  app.post('/api/analytics/analyze-all', async (_req, res) => {
    try {
      const pending = listUnanalyzedUserMessages(20);
      if (pending.length === 0) {
        res.json({ analyzedCount: 0, overview: getAnalyticsOverview() });
        return;
      }

      const ai = createGeminiClient();
      let analyzedCount = 0;

      for (const item of pending) {
        const classified = await classifyTeacherStressMessage(ai, item.text);
        upsertStressAnalysis({
          threadId: item.threadId,
          messageId: item.messageId,
          categoryId: classified.categoryId,
          secondaryCategoryId: classified.secondaryCategoryId,
          intensity: classified.intensity,
          emotion: classified.emotion,
          triggerSummary: classified.triggerSummary,
          carePoint: classified.carePoint,
          createdAt: item.createdAt,
        });
        analyzedCount += 1;
      }

      res.json({ analyzedCount, overview: getAnalyticsOverview() });
    } catch (err) {
      const mapped = classifyGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/analytics/report', async (_req, res) => {
    try {
      const overview = getAnalyticsOverview();
      if (overview.totalAnalyzed === 0) {
        res.status(400).json({ error: '분석할 상담 기록이 아직 없습니다. 먼저 대화를 나누어 주세요.' });
        return;
      }

      const ai = createGeminiClient();
      const categoryLines = overview.categories
        .filter((c) => c.count > 0)
        .map((c) => {
          const meta = getStressCategoryById(c.categoryId);
          return `- ${meta.label}: ${c.count}건 (${c.sharePercent}%, 평균 부담도 ${c.avgIntensity}/5)`;
        })
        .join('\n');

      const emotionLines = overview.topEmotions
        .map((e) => `${e.emotion}(${e.count}회)`)
        .join(', ');

      const recordSamples = overview.records
        .slice(0, 15)
        .map((r) => {
          const meta = getStressCategoryById(r.categoryId);
          return `[${meta.label} / 부담도 ${r.intensity}/5 / 감정: ${r.emotion}] ${r.triggerSummary} (배려: ${r.carePoint})`;
        })
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `아래는 한 교사 선생님이 상담실에서 나눈 대화들의 스트레스 분류 데이터입니다. 이 데이터를 바탕으로 선생님의 마음을 깊이 이해하는 '맞춤 마음 패턴 리포트'를 작성해 주세요.\n\n[분야별 집계]\n${categoryLines}\n\n[자주 나타난 감정]\n${emotionLines}\n\n[최근 상담 요지]\n${recordSamples}`,
        config: {
          systemInstruction: `당신은 교사 전문 심리상담가입니다. 교사의 누적 상담 분류 데이터를 바탕으로 따뜻하고 통찰력 있는 한국어(존중하는 해요체) 맞춤 리포트를 작성합니다.
판단하거나 가르치려 들지 말고, 선생님이 가장 무겁게 짊어지고 있는 영역을 짚어주며 앞으로 이 상담 앱이 선생님을 어떻게 더 잘 도울지 구체적으로 약속하세요. 마크다운 기호는 쓰지 마세요.`,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: '선생님의 최근 마음 흐름을 한 줄로 요약하는 따뜻한 제목 (24자 내외)',
              },
              patternNarrative: {
                type: Type.STRING,
                description: '가장 큰 스트레스 분야와 감정 흐름을 깊이 공감하며 풀어내는 2문단 분석',
              },
              strengthNote: {
                type: Type.STRING,
                description: '힘든 대화 속에서도 드러난 선생님만의 책임감과 버텨낸 강점을 짚어주는 2~3문장',
              },
              counselorStrategy: {
                type: Type.STRING,
                description: '이 데이터를 바탕으로 앞으로 다독임 상담사가 선생님을 어떻게 맞춤 상담할지 설명하는 2~3문장',
              },
              suggestedTopics: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '선생님이 다음 상담에서 가볍게 꺼내보면 좋을 맞춤 대화 주제 3개',
              },
            },
            required: [
              'headline',
              'patternNarrative',
              'strengthNote',
              'counselorStrategy',
              'suggestedTopics',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        headline?: string;
        patternNarrative?: string;
        strengthNote?: string;
        counselorStrategy?: string;
        suggestedTopics?: unknown;
      };

      const topics = Array.isArray(parsed.suggestedTopics)
        ? parsed.suggestedTopics
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .slice(0, 3)
        : [];

      const report = {
        headline: parsed.headline?.trim() || '선생님의 마음을 가장 무겁게 누르던 자리',
        patternNarrative: parsed.patternNarrative?.trim() || '',
        strengthNote: parsed.strengthNote?.trim() || '',
        counselorStrategy: parsed.counselorStrategy?.trim() || '',
        suggestedTopics: topics,
        generatedAt: new Date().toISOString(),
        basedOnCount: overview.totalAnalyzed,
      };

      saveLatestPersonalizedReport(report);
      res.status(201).json({ report, overview: getAnalyticsOverview() });
    } catch (err) {
      const mapped = classifyGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.patch('/api/analytics/settings', (req, res) => {
    try {
      const body = req.body as { personalizationEnabled?: unknown };
      if (typeof body.personalizationEnabled !== 'boolean') {
        res.status(400).json({ error: '설정 값이 올바르지 않습니다.' });
        return;
      }
      setPersonalizationEnabled(body.personalizationEnabled);
      res.json({ overview: getAnalyticsOverview() });
    } catch {
      res.status(500).json({ error: '맞춤 상담 설정을 변경하지 못했습니다.' });
    }
  });

  app.patch('/api/analytics/records/:id', (req, res) => {
    try {
      const id = req.params.id;
      const body = req.body as { categoryId?: unknown };
      if (!id || id.length > 100 || !isStressCategoryId(body.categoryId)) {
        res.status(400).json({ error: '올바른 스트레스 분류 항목을 선택해 주세요.' });
        return;
      }
      const updated = updateStressRecordCategory(id, body.categoryId);
      if (!updated) {
        res.status(404).json({ error: '해당 분석 기록을 찾을 수 없습니다.' });
        return;
      }
      res.json({ record: updated, overview: getAnalyticsOverview() });
    } catch {
      res.status(500).json({ error: '분류를 수정하지 못했습니다.' });
    }
  });

  app.delete('/api/analytics/records/:id', (req, res) => {
    try {
      const id = req.params.id;
      if (!id || id.length > 100) {
        res.status(400).json({ error: '올바르지 않은 기록 ID입니다.' });
        return;
      }
      const deleted = deleteStressRecord(id);
      if (!deleted) {
        res.status(404).json({ error: '삭제할 분석 기록을 찾을 수 없습니다.' });
        return;
      }
      res.json({ ok: true, overview: getAnalyticsOverview() });
    } catch {
      res.status(500).json({ error: '분석 기록을 삭제하지 못했습니다.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Server-Persisted Archive & AI Synthesis Routes
  // ---------------------------------------------------------------------------
  app.get('/api/archive', (req, res) => {
    try {
      const type = typeof req.query.type === 'string' ? req.query.type : undefined;
      const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : undefined;
      const entries = listArchiveEntries({ type, q });
      res.json({ entries });
    } catch {
      res.status(500).json({ error: '위로 서랍 기록을 불러오지 못했습니다.' });
    }
  });

  app.post('/api/archive/quotes', (req, res) => {
    try {
      const body = req.body as {
        text?: unknown;
        personaName?: unknown;
        threadTitle?: unknown;
      };
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!text || text.length > 8000) {
        res.status(400).json({ error: '저장할 문장이 올바르지 않습니다.' });
        return;
      }
      const personaName =
        typeof body.personaName === 'string' && body.personaName.trim()
          ? body.personaName.trim().slice(0, 60)
          : '서윤 상담가';
      const threadTitle =
        typeof body.threadTitle === 'string' && body.threadTitle.trim()
          ? body.threadTitle.trim().slice(0, 100)
          : '상담 기록';

      const result = toggleSavedQuote({ text, personaName, threadTitle });
      res.json(result);
    } catch {
      res.status(500).json({ error: '문장을 서랍에 저장하지 못했습니다.' });
    }
  });

  app.delete('/api/archive/:id', (req, res) => {
    try {
      const id = req.params.id;
      if (!id || id.length > 100) {
        res.status(400).json({ error: '올바르지 않은 기록 ID입니다.' });
        return;
      }
      const removed = deleteArchiveEntry(id);
      if (!removed) {
        res.status(404).json({ error: '삭제할 기록을 찾을 수 없습니다.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: '기록을 삭제하지 못했습니다.' });
    }
  });

  app.post('/api/letter', async (req, res) => {
    const body = req.body as { threadId?: unknown };
    const threadId = typeof body.threadId === 'string' ? body.threadId.trim() : '';

    if (!threadId || threadId.length > 100) {
      res.status(400).json({ error: '편지를 쓸 상담 대화를 찾을 수 없습니다.' });
      return;
    }

    const thread = getThreadById(threadId);
    if (!thread) {
      res.status(404).json({ error: '해당 상담 대화가 서버에 존재하지 않습니다.' });
      return;
    }

    const validMessages = thread.messages.filter((m) => m.text.trim().length > 0).slice(-24);
    if (!validMessages.some((m) => m.role === 'user')) {
      res.status(400).json({ error: '편지를 쓰기 전에 대화를 한두 마디 먼저 나누어 주세요.' });
      return;
    }

    const persona = getPersonaById(thread.personaId);
    const transcript = validMessages
      .map((m) => `${m.role === 'user' ? '선생님' : persona.name}: ${m.text}`)
      .join('\n\n');

    try {
      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `아래는 방금 선생님과 나눈 상담 대화입니다. 이 대화 속 선생님의 지친 마음을 어루만지고, 오래 간직할 수 있는 따뜻한 '오늘의 위로 편지'를 작성해 주세요.\n\n[대화 내용]\n${transcript}`,
        config: {
          systemInstruction: `당신은 '${persona.name}'(${persona.role})입니다. 선생님과 나눈 대화를 바탕으로 진심이 담긴 서정적이고 따뜻한 위로 편지를 작성합니다. 마크다운 기호 없이 정갈한 한국어 해요체로 씁니다.`,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: '편지의 서정적이고 간결한 제목 (15자 내외)',
              },
              salutation: {
                type: Type.STRING,
                description: '선생님을 향한 따뜻한 첫인사 한 줄',
              },
              body: {
                type: Type.STRING,
                description: '대화에서 드러난 선생님의 수고와 감정을 구체적으로 다독이는 3문단 분량의 편지 본문 (문단은 줄바꿈 두 번으로 구분)',
              },
              tomorrowNote: {
                type: Type.STRING,
                description: '내일을 위해 선생님께 건네는 아주 작고 부담 없는 한 문장의 응원',
              },
            },
            required: ['title', 'salutation', 'body', 'tomorrowNote'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        title?: string;
        salutation?: string;
        body?: string;
        tomorrowNote?: string;
      };

      if (!parsed.title || !parsed.body) {
        throw new Error('EMPTY_LETTER_RESPONSE');
      }

      const savedLetter = insertComfortLetter({
        title: parsed.title,
        salutation: parsed.salutation ?? '오늘도 애쓰신 선생님께,',
        body: parsed.body,
        tomorrowNote:
          parsed.tomorrowNote ?? '내일은 오늘보다 아주 조금 더 숨 쉴 틈이 있기를 바랍니다.',
        personaName: persona.name,
      });

      res.status(201).json({ letter: savedLetter });
    } catch (err) {
      const mapped = classifyGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/comfort-note', async (req, res) => {
    const body = req.body as {
      moodId?: unknown;
      moodLabel?: unknown;
      note?: unknown;
    };

    const moodId = typeof body.moodId === 'string' && body.moodId.trim() ? body.moodId.trim().slice(0, 40) : 'calm';
    const moodLabel = typeof body.moodLabel === 'string' ? body.moodLabel.trim().slice(0, 60) : '';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 400) : '';

    if (!moodLabel) {
      res.status(400).json({ error: '오늘의 마음 날씨를 선택해 주세요.' });
      return;
    }

    try {
      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `선생님이 기록한 오늘의 마음 날씨: "${moodLabel}"\n선생님의 한 줄 메모: "${note || '(별도의 메모 없이 조용히 기록함)'}"\n\n이 선생님께 건네는 따뜻하고 담백한 위로의 답장을 2~3문장으로 작성해 주세요.`,
        config: {
          systemInstruction:
            '당신은 지친 교사의 하루를 다독이는 따뜻한 상담가입니다. 과장되거나 뻔한 칭찬 대신, 교사의 하루를 진심으로 헤아리는 담백하고 온기 있는 한국어 해요체 2~3문장으로만 답하세요. 마크다운 기호는 쓰지 마세요.',
        },
      });

      const comfortReply = (response.text ?? '').trim();
      if (!comfortReply) {
        throw new Error('EMPTY_COMFORT_NOTE');
      }

      const entry = insertMoodEntry({
        moodId,
        moodLabel,
        note,
        comfortReply,
      });

      res.status(201).json({ entry });
    } catch (err) {
      const mapped = classifyGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // ---------------------------------------------------------------------------
  // Server Data Summary, Backup Export, Import, and Clear
  // ---------------------------------------------------------------------------
  app.get('/api/data/summary', (_req, res) => {
    try {
      const summary = getDataSummary();
      res.json({ summary });
    } catch {
      res.status(500).json({ error: '데이터 현황을 불러오지 못했습니다.' });
    }
  });

  app.get('/api/data/export', (_req, res) => {
    try {
      const backup = exportAllData();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="dadogim-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      );
      res.json(backup);
    } catch {
      res.status(500).json({ error: '백업 파일을 생성하지 못했습니다.' });
    }
  });

  app.post('/api/data/import', (req, res) => {
    try {
      const body = req.body as { threads?: unknown; archive?: unknown };
      if (!body || typeof body !== 'object' || (!Array.isArray(body.threads) && !Array.isArray(body.archive))) {
        res.status(400).json({ error: '올바른 다독임 백업 파일 형식이 아닙니다.' });
        return;
      }
      const result = importBackupData({
        threads: Array.isArray(body.threads) ? body.threads : [],
        archive: Array.isArray(body.archive) ? body.archive : [],
      });
      res.json(result);
    } catch {
      res.status(500).json({ error: '백업 데이터를 가져오지 못했습니다.' });
    }
  });

  app.delete('/api/data/all', (req, res) => {
    try {
      const body = req.body as { confirm?: unknown };
      if (body?.confirm !== 'DELETE_ALL') {
        res.status(400).json({ error: '삭제 확인 절차가 필요합니다.' });
        return;
      }
      clearAllData();
      const freshThread = createThread('empathy');
      res.json({ ok: true, thread: freshThread });
    } catch {
      res.status(500).json({ error: '기록을 초기화하지 못했습니다.' });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dadogim server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
