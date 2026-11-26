import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { getPersonaById, type PersonaId } from '../src/shared/personas.ts';
import {
  getStressCategoryById,
  isStressCategoryId,
  STRESS_CATEGORIES,
  type StressCategoryId,
} from '../src/shared/stressCategories.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.resolve(PROJECT_ROOT, 'data');
const DB_PATH = path.resolve(DATA_DIR, 'dadogim.sqlite');

export interface DbMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
}

export interface DbThread {
  id: string;
  title: string;
  personaId: PersonaId;
  pinned: boolean;
  topCategoryId: StressCategoryId | null;
  messages: DbMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface DbComfortLetterEntry {
  id: string;
  type: 'letter';
  title: string;
  salutation: string;
  body: string;
  tomorrowNote: string;
  personaName: string;
  createdAt: string;
}

export interface DbSavedQuoteEntry {
  id: string;
  type: 'quote';
  text: string;
  personaName: string;
  threadTitle: string;
  createdAt: string;
}

export interface DbMoodCheckEntry {
  id: string;
  type: 'mood';
  moodId: string;
  moodLabel: string;
  note: string;
  comfortReply: string;
  createdAt: string;
}

export type DbArchiveEntry =
  | DbComfortLetterEntry
  | DbSavedQuoteEntry
  | DbMoodCheckEntry;

export interface DbDataSummary {
  threadCount: number;
  messageCount: number;
  letterCount: number;
  quoteCount: number;
  moodCount: number;
  latestActivityAt: string | null;
}

export interface DbStressAnalysisRecord {
  id: string;
  threadId: string;
  threadTitle: string;
  messageId: string | null;
  categoryId: StressCategoryId;
  secondaryCategoryId: StressCategoryId | null;
  intensity: number;
  emotion: string;
  triggerSummary: string;
  carePoint: string;
  createdAt: string;
}

export interface DbPersonalizedReport {
  headline: string;
  patternNarrative: string;
  strengthNote: string;
  counselorStrategy: string;
  suggestedTopics: string[];
  generatedAt: string;
  basedOnCount: number;
}

export interface DbAnalyticsOverview {
  totalAnalyzed: number;
  unanalyzedUserMessages: number;
  personalizationEnabled: boolean;
  topCategoryId: StressCategoryId | null;
  categories: {
    categoryId: StressCategoryId;
    count: number;
    sharePercent: number;
    avgIntensity: number;
  }[];
  topEmotions: { emotion: string; count: number }[];
  records: DbStressAnalysisRecord[];
  latestReport: DbPersonalizedReport | null;
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

function escapeLikePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, '\\$&')}%`;
}

function initDatabase(): DatabaseSync {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS threads (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      persona_id TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'model')),
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      seq INTEGER NOT NULL,
      FOREIGN KEY (thread_id) REFERENCES threads(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_messages_thread_seq
      ON messages(thread_id, seq);

    CREATE TABLE IF NOT EXISTS archive_entries (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK(type IN ('letter', 'quote', 'mood')),
      title TEXT,
      salutation TEXT,
      body TEXT,
      tomorrow_note TEXT,
      persona_name TEXT,
      thread_title TEXT,
      mood_id TEXT,
      mood_label TEXT,
      note TEXT,
      comfort_reply TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_archive_type_created
      ON archive_entries(type, created_at DESC);

    CREATE TABLE IF NOT EXISTS stress_analyses (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL,
      message_id TEXT UNIQUE,
      category_id TEXT NOT NULL,
      secondary_category_id TEXT,
      intensity INTEGER NOT NULL CHECK(intensity BETWEEN 1 AND 5),
      emotion TEXT NOT NULL,
      trigger_summary TEXT NOT NULL,
      care_point TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (thread_id) REFERENCES threads(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_stress_category_created
      ON stress_analyses(category_id, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_stress_thread
      ON stress_analyses(thread_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  return db;
}

const db = initDatabase();

interface ThreadRow {
  id: string;
  title: string;
  persona_id: string;
  pinned: number;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  thread_id: string;
  role: 'user' | 'model';
  text: string;
  created_at: string;
  seq: number;
}

interface ArchiveRow {
  id: string;
  type: 'letter' | 'quote' | 'mood';
  title: string | null;
  salutation: string | null;
  body: string | null;
  tomorrow_note: string | null;
  persona_name: string | null;
  thread_title: string | null;
  mood_id: string | null;
  mood_label: string | null;
  note: string | null;
  comfort_reply: string | null;
  created_at: string;
}

interface StressRow {
  id: string;
  thread_id: string;
  thread_title: string | null;
  message_id: string | null;
  category_id: string;
  secondary_category_id: string | null;
  intensity: number;
  emotion: string;
  trigger_summary: string;
  care_point: string;
  created_at: string;
}

function mapArchiveRow(row: ArchiveRow): DbArchiveEntry {
  if (row.type === 'letter') {
    return {
      id: row.id,
      type: 'letter',
      title: row.title ?? '오늘의 위로 편지',
      salutation: row.salutation ?? '선생님께,',
      body: row.body ?? '',
      tomorrowNote: row.tomorrow_note ?? '',
      personaName: row.persona_name ?? '서윤 상담가',
      createdAt: row.created_at,
    };
  }
  if (row.type === 'quote') {
    return {
      id: row.id,
      type: 'quote',
      text: row.body ?? '',
      personaName: row.persona_name ?? '서윤 상담가',
      threadTitle: row.thread_title ?? '상담 기록',
      createdAt: row.created_at,
    };
  }
  return {
    id: row.id,
    type: 'mood',
    moodId: row.mood_id ?? 'calm',
    moodLabel: row.mood_label ?? '오늘의 마음',
    note: row.note ?? '',
    comfortReply: row.comfort_reply ?? '',
    createdAt: row.created_at,
  };
}

function loadMessagesForThreadIds(threadIds: string[]): Map<string, DbMessage[]> {
  const map = new Map<string, DbMessage[]>();
  if (threadIds.length === 0) return map;

  const placeholders = threadIds.map(() => '?').join(', ');
  const stmt = db.prepare(
    `SELECT id, thread_id, role, text, created_at, seq
     FROM messages
     WHERE thread_id IN (${placeholders})
     ORDER BY seq ASC, created_at ASC`,
  );
  const rows = stmt.all(...threadIds) as unknown as MessageRow[];

  for (const row of rows) {
    const list = map.get(row.thread_id) ?? [];
    list.push({
      id: row.id,
      role: row.role,
      text: row.text,
      createdAt: row.created_at,
    });
    map.set(row.thread_id, list);
  }
  return map;
}

function loadTopCategoryForThreadIds(
  threadIds: string[],
): Map<string, StressCategoryId> {
  const map = new Map<string, StressCategoryId>();
  if (threadIds.length === 0) return map;

  const placeholders = threadIds.map(() => '?').join(', ');
  const rows = db
    .prepare(
      `SELECT thread_id, category_id, COUNT(*) AS cnt, MAX(created_at) AS latest
       FROM stress_analyses
       WHERE thread_id IN (${placeholders})
       GROUP BY thread_id, category_id
       ORDER BY cnt DESC, latest DESC`,
    )
    .all(...threadIds) as unknown as {
    thread_id: string;
    category_id: string;
    cnt: number;
    latest: string;
  }[];

  for (const row of rows) {
    if (!map.has(row.thread_id) && isStressCategoryId(row.category_id)) {
      map.set(row.thread_id, row.category_id);
    }
  }
  return map;
}

export function listThreads(options?: { q?: string; personaId?: string }): DbThread[] {
  const conditions: string[] = [];
  const params: string[] = [];

  const q = options?.q?.trim();
  if (q) {
    const pattern = escapeLikePattern(q);
    conditions.push(
      `(t.title LIKE ? ESCAPE '\\' OR EXISTS (
        SELECT 1 FROM messages m
        WHERE m.thread_id = t.id AND m.text LIKE ? ESCAPE '\\'
      ))`,
    );
    params.push(pattern, pattern);
  }

  const personaId = options?.personaId?.trim();
  if (personaId && ['empathy', 'senior', 'mindful', 'letter'].includes(personaId)) {
    conditions.push('t.persona_id = ?');
    params.push(personaId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const stmt = db.prepare(
    `SELECT id, title, persona_id, pinned, created_at, updated_at
     FROM threads t
     ${whereClause}
     ORDER BY pinned DESC, updated_at DESC`,
  );
  const rows = stmt.all(...params) as unknown as ThreadRow[];

  const threadIds = rows.map((r) => r.id);
  const msgMap = loadMessagesForThreadIds(threadIds);
  const catMap = loadTopCategoryForThreadIds(threadIds);

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    personaId: getPersonaById(row.persona_id).id,
    pinned: row.pinned === 1,
    topCategoryId: catMap.get(row.id) ?? null,
    messages: msgMap.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export function getThreadById(threadId: string): DbThread | null {
  const row = db
    .prepare(
      'SELECT id, title, persona_id, pinned, created_at, updated_at FROM threads WHERE id = ?',
    )
    .get(threadId) as ThreadRow | undefined;

  if (!row) return null;

  const msgMap = loadMessagesForThreadIds([row.id]);
  const catMap = loadTopCategoryForThreadIds([row.id]);
  return {
    id: row.id,
    title: row.title,
    personaId: getPersonaById(row.persona_id).id,
    pinned: row.pinned === 1,
    topCategoryId: catMap.get(row.id) ?? null,
    messages: msgMap.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createThread(personaIdInput = 'empathy'): DbThread {
  const persona = getPersonaById(personaIdInput);
  const now = new Date().toISOString();
  const threadId = generateId('thread');
  const greetingId = generateId('msg');

  db.exec('BEGIN');
  try {
    db.prepare(
      'INSERT INTO threads (id, title, persona_id, pinned, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?)',
    ).run(threadId, '새로운 상담', persona.id, now, now);

    db.prepare(
      'INSERT INTO messages (id, thread_id, role, text, created_at, seq) VALUES (?, ?, ?, ?, ?, 1)',
    ).run(greetingId, threadId, 'model', persona.greeting, now);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    id: threadId,
    title: '새로운 상담',
    personaId: persona.id,
    pinned: false,
    topCategoryId: null,
    messages: [
      {
        id: greetingId,
        role: 'model',
        text: persona.greeting,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export function updateThread(
  threadId: string,
  patch: { title?: string; pinned?: boolean; personaId?: string },
): DbThread | null {
  const existing = getThreadById(threadId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextTitle =
    typeof patch.title === 'string' && patch.title.trim().length > 0
      ? patch.title.trim().slice(0, 80)
      : existing.title;
  const nextPinned =
    typeof patch.pinned === 'boolean' ? (patch.pinned ? 1 : 0) : existing.pinned ? 1 : 0;

  const hasUserMessages = existing.messages.some((m) => m.role === 'user');
  const canSwitchPersona =
    typeof patch.personaId === 'string' && !hasUserMessages;
  const nextPersona = canSwitchPersona
    ? getPersonaById(patch.personaId!)
    : getPersonaById(existing.personaId);

  db.exec('BEGIN');
  try {
    db.prepare(
      'UPDATE threads SET title = ?, persona_id = ?, pinned = ?, updated_at = ? WHERE id = ?',
    ).run(nextTitle, nextPersona.id, nextPinned, now, threadId);

    if (canSwitchPersona && nextPersona.id !== existing.personaId) {
      db.prepare('DELETE FROM messages WHERE thread_id = ?').run(threadId);
      db.prepare(
        'INSERT INTO messages (id, thread_id, role, text, created_at, seq) VALUES (?, ?, ?, ?, ?, 1)',
      ).run(generateId('msg'), threadId, 'model', nextPersona.greeting, now);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getThreadById(threadId);
}

export function deleteThread(threadId: string): boolean {
  const result = db.prepare('DELETE FROM threads WHERE id = ?').run(threadId);
  return Number(result.changes) > 0;
}

export function appendMessage(
  threadId: string,
  role: 'user' | 'model',
  text: string,
  options?: { autoTitleFromMessage?: boolean },
): { message: DbMessage; threadTitle: string } {
  const now = new Date().toISOString();
  const msgId = generateId('msg');

  db.exec('BEGIN');
  try {
    const seqRow = db
      .prepare('SELECT COALESCE(MAX(seq), 0) AS max_seq FROM messages WHERE thread_id = ?')
      .get(threadId) as { max_seq: number } | undefined;
    const nextSeq = (seqRow?.max_seq ?? 0) + 1;

    db.prepare(
      'INSERT INTO messages (id, thread_id, role, text, created_at, seq) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(msgId, threadId, role, text, now, nextSeq);

    const threadRow = db
      .prepare('SELECT title FROM threads WHERE id = ?')
      .get(threadId) as { title: string } | undefined;
    let title = threadRow?.title ?? '새로운 상담';

    if (options?.autoTitleFromMessage && role === 'user' && title === '새로운 상담') {
      const compact = text.replace(/\s+/g, ' ').trim();
      title = compact.length > 24 ? `${compact.slice(0, 24)}…` : compact;
    }

    db.prepare('UPDATE threads SET title = ?, updated_at = ? WHERE id = ?').run(
      title,
      now,
      threadId,
    );

    db.exec('COMMIT');
    return {
      message: { id: msgId, role, text, createdAt: now },
      threadTitle: title,
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function deleteMessageById(messageId: string): void {
  db.prepare('DELETE FROM messages WHERE id = ?').run(messageId);
}

export function listArchiveEntries(options?: {
  type?: string;
  q?: string;
}): DbArchiveEntry[] {
  const conditions: string[] = [];
  const params: string[] = [];

  const type = options?.type?.trim();
  if (type && ['letter', 'quote', 'mood'].includes(type)) {
    conditions.push('type = ?');
    params.push(type);
  }

  const q = options?.q?.trim();
  if (q) {
    const pattern = escapeLikePattern(q);
    conditions.push(
      `(COALESCE(title, '') LIKE ? ESCAPE '\\'
        OR COALESCE(body, '') LIKE ? ESCAPE '\\'
        OR COALESCE(tomorrow_note, '') LIKE ? ESCAPE '\\'
        OR COALESCE(note, '') LIKE ? ESCAPE '\\'
        OR COALESCE(comfort_reply, '') LIKE ? ESCAPE '\\'
        OR COALESCE(mood_label, '') LIKE ? ESCAPE '\\'
        OR COALESCE(persona_name, '') LIKE ? ESCAPE '\\')`,
    );
    params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT id, type, title, salutation, body, tomorrow_note, persona_name,
              thread_title, mood_id, mood_label, note, comfort_reply, created_at
       FROM archive_entries
       ${whereClause}
       ORDER BY created_at DESC`,
    )
    .all(...params) as unknown as ArchiveRow[];

  return rows.map(mapArchiveRow);
}

export function toggleSavedQuote(params: {
  text: string;
  personaName: string;
  threadTitle: string;
}): { action: 'saved' | 'removed'; entry?: DbSavedQuoteEntry; removedId?: string } {
  const existing = db
    .prepare('SELECT id FROM archive_entries WHERE type = ? AND body = ? LIMIT 1')
    .get('quote', params.text) as { id: string } | undefined;

  if (existing) {
    db.prepare('DELETE FROM archive_entries WHERE id = ?').run(existing.id);
    return { action: 'removed', removedId: existing.id };
  }

  const id = generateId('quote');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO archive_entries
      (id, type, body, persona_name, thread_title, created_at)
     VALUES (?, 'quote', ?, ?, ?, ?)`,
  ).run(id, params.text, params.personaName, params.threadTitle, now);

  return {
    action: 'saved',
    entry: {
      id,
      type: 'quote',
      text: params.text,
      personaName: params.personaName,
      threadTitle: params.threadTitle,
      createdAt: now,
    },
  };
}

export function insertComfortLetter(params: {
  title: string;
  salutation: string;
  body: string;
  tomorrowNote: string;
  personaName: string;
}): DbComfortLetterEntry {
  const id = generateId('letter');
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO archive_entries
      (id, type, title, salutation, body, tomorrow_note, persona_name, created_at)
     VALUES (?, 'letter', ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    params.title,
    params.salutation,
    params.body,
    params.tomorrowNote,
    params.personaName,
    now,
  );

  return {
    id,
    type: 'letter',
    title: params.title,
    salutation: params.salutation,
    body: params.body,
    tomorrowNote: params.tomorrowNote,
    personaName: params.personaName,
    createdAt: now,
  };
}

export function insertMoodEntry(params: {
  moodId: string;
  moodLabel: string;
  note: string;
  comfortReply: string;
}): DbMoodCheckEntry {
  const id = generateId('mood');
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO archive_entries
      (id, type, mood_id, mood_label, note, comfort_reply, created_at)
     VALUES (?, 'mood', ?, ?, ?, ?, ?)`,
  ).run(id, params.moodId, params.moodLabel, params.note, params.comfortReply, now);

  return {
    id,
    type: 'mood',
    moodId: params.moodId,
    moodLabel: params.moodLabel,
    note: params.note,
    comfortReply: params.comfortReply,
    createdAt: now,
  };
}

export function deleteArchiveEntry(entryId: string): boolean {
  const result = db.prepare('DELETE FROM archive_entries WHERE id = ?').run(entryId);
  return Number(result.changes) > 0;
}

// ---------------------------------------------------------------------------
// Stress Classification & Personalization Storage
// ---------------------------------------------------------------------------
export function getSetting(key: string): string | null {
  const row = db
    .prepare('SELECT value FROM app_settings WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, value);
}

export function isPersonalizationEnabled(): boolean {
  const val = getSetting('personalization_enabled');
  return val === null ? true : val === 'true';
}

export function setPersonalizationEnabled(enabled: boolean): void {
  setSetting('personalization_enabled', enabled ? 'true' : 'false');
}

export function getLatestPersonalizedReport(): DbPersonalizedReport | null {
  const raw = getSetting('latest_ai_report');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DbPersonalizedReport;
  } catch {
    return null;
  }
}

export function saveLatestPersonalizedReport(report: DbPersonalizedReport): void {
  setSetting('latest_ai_report', JSON.stringify(report));
}

export function upsertStressAnalysis(params: {
  threadId: string;
  messageId: string;
  categoryId: StressCategoryId;
  secondaryCategoryId: StressCategoryId | null;
  intensity: number;
  emotion: string;
  triggerSummary: string;
  carePoint: string;
  createdAt?: string;
}): DbStressAnalysisRecord {
  const id = generateId('stress');
  const createdAt = params.createdAt ?? new Date().toISOString();
  const safeIntensity = Math.min(5, Math.max(1, Math.round(params.intensity)));
  const safeCategory = getStressCategoryById(params.categoryId).id;
  const safeSecondary =
    params.secondaryCategoryId &&
    isStressCategoryId(params.secondaryCategoryId) &&
    params.secondaryCategoryId !== safeCategory
      ? params.secondaryCategoryId
      : null;

  db.prepare(
    `INSERT INTO stress_analyses
      (id, thread_id, message_id, category_id, secondary_category_id, intensity, emotion, trigger_summary, care_point, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(message_id) DO UPDATE SET
       category_id = excluded.category_id,
       secondary_category_id = excluded.secondary_category_id,
       intensity = excluded.intensity,
       emotion = excluded.emotion,
       trigger_summary = excluded.trigger_summary,
       care_point = excluded.care_point`,
  ).run(
    id,
    params.threadId,
    params.messageId,
    safeCategory,
    safeSecondary,
    safeIntensity,
    params.emotion.trim().slice(0, 30) || '피로감',
    params.triggerSummary.trim().slice(0, 140),
    params.carePoint.trim().slice(0, 180),
    createdAt,
  );

  const row = db
    .prepare(
      `SELECT s.id, s.thread_id, t.title AS thread_title, s.message_id, s.category_id,
              s.secondary_category_id, s.intensity, s.emotion, s.trigger_summary, s.care_point, s.created_at
       FROM stress_analyses s
       LEFT JOIN threads t ON t.id = s.thread_id
       WHERE s.message_id = ?`,
    )
    .get(params.messageId) as unknown as StressRow;

  return {
    id: row.id,
    threadId: row.thread_id,
    threadTitle: row.thread_title ?? '상담 기록',
    messageId: row.message_id,
    categoryId: getStressCategoryById(row.category_id).id,
    secondaryCategoryId:
      row.secondary_category_id && isStressCategoryId(row.secondary_category_id)
        ? row.secondary_category_id
        : null,
    intensity: row.intensity,
    emotion: row.emotion,
    triggerSummary: row.trigger_summary,
    carePoint: row.care_point,
    createdAt: row.created_at,
  };
}

export function updateStressRecordCategory(
  recordId: string,
  categoryId: StressCategoryId,
): DbStressAnalysisRecord | null {
  const safeCategory = getStressCategoryById(categoryId).id;
  const res = db
    .prepare('UPDATE stress_analyses SET category_id = ? WHERE id = ?')
    .run(safeCategory, recordId);

  if (Number(res.changes) === 0) return null;

  const row = db
    .prepare(
      `SELECT s.id, s.thread_id, t.title AS thread_title, s.message_id, s.category_id,
              s.secondary_category_id, s.intensity, s.emotion, s.trigger_summary, s.care_point, s.created_at
       FROM stress_analyses s
       LEFT JOIN threads t ON t.id = s.thread_id
       WHERE s.id = ?`,
    )
    .get(recordId) as unknown as StressRow | undefined;

  if (!row) return null;
  return {
    id: row.id,
    threadId: row.thread_id,
    threadTitle: row.thread_title ?? '상담 기록',
    messageId: row.message_id,
    categoryId: getStressCategoryById(row.category_id).id,
    secondaryCategoryId:
      row.secondary_category_id && isStressCategoryId(row.secondary_category_id)
        ? row.secondary_category_id
        : null,
    intensity: row.intensity,
    emotion: row.emotion,
    triggerSummary: row.trigger_summary,
    carePoint: row.care_point,
    createdAt: row.created_at,
  };
}

export function deleteStressRecord(recordId: string): boolean {
  const res = db.prepare('DELETE FROM stress_analyses WHERE id = ?').run(recordId);
  return Number(res.changes) > 0;
}

export function listUnanalyzedUserMessages(limit = 20): {
  messageId: string;
  threadId: string;
  text: string;
  createdAt: string;
}[] {
  const rows = db
    .prepare(
      `SELECT m.id AS message_id, m.thread_id, m.text, m.created_at
       FROM messages m
       LEFT JOIN stress_analyses s ON s.message_id = m.id
       WHERE m.role = 'user' AND s.id IS NULL AND LENGTH(TRIM(m.text)) >= 2
       ORDER BY m.created_at DESC
       LIMIT ?`,
    )
    .all(limit) as unknown as {
    message_id: string;
    thread_id: string;
    text: string;
    created_at: string;
  }[];

  return rows.map((r) => ({
    messageId: r.message_id,
    threadId: r.thread_id,
    text: r.text,
    createdAt: r.created_at,
  }));
}

export function getAnalyticsOverview(): DbAnalyticsOverview {
  const rows = db
    .prepare(
      `SELECT s.id, s.thread_id, t.title AS thread_title, s.message_id, s.category_id,
              s.secondary_category_id, s.intensity, s.emotion, s.trigger_summary, s.care_point, s.created_at
       FROM stress_analyses s
       LEFT JOIN threads t ON t.id = s.thread_id
       ORDER BY s.created_at DESC`,
    )
    .all() as unknown as StressRow[];

  const unanalyzedRow = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM messages m
       LEFT JOIN stress_analyses s ON s.message_id = m.id
       WHERE m.role = 'user' AND s.id IS NULL AND LENGTH(TRIM(m.text)) >= 2`,
    )
    .get() as { count: number };

  const records: DbStressAnalysisRecord[] = rows.map((row) => ({
    id: row.id,
    threadId: row.thread_id,
    threadTitle: row.thread_title ?? '상담 기록',
    messageId: row.message_id,
    categoryId: getStressCategoryById(row.category_id).id,
    secondaryCategoryId:
      row.secondary_category_id && isStressCategoryId(row.secondary_category_id)
        ? row.secondary_category_id
        : null,
    intensity: row.intensity,
    emotion: row.emotion,
    triggerSummary: row.trigger_summary,
    carePoint: row.care_point,
    createdAt: row.created_at,
  }));

  const totalAnalyzed = records.length;

  const bucketMap = new Map<
    StressCategoryId,
    { count: number; intensitySum: number }
  >();
  for (const cat of STRESS_CATEGORIES) {
    bucketMap.set(cat.id, { count: 0, intensitySum: 0 });
  }

  const emotionCounts = new Map<string, number>();

  for (const rec of records) {
    const bucket = bucketMap.get(rec.categoryId);
    if (bucket) {
      bucket.count += 1;
      bucket.intensitySum += rec.intensity;
    }
    const cleanEmotion = rec.emotion.trim();
    if (cleanEmotion) {
      emotionCounts.set(cleanEmotion, (emotionCounts.get(cleanEmotion) ?? 0) + 1);
    }
  }

  const categories = STRESS_CATEGORIES.map((cat) => {
    const bucket = bucketMap.get(cat.id) ?? { count: 0, intensitySum: 0 };
    return {
      categoryId: cat.id,
      count: bucket.count,
      sharePercent:
        totalAnalyzed > 0 ? Math.round((bucket.count / totalAnalyzed) * 100) : 0,
      avgIntensity:
        bucket.count > 0
          ? Number((bucket.intensitySum / bucket.count).toFixed(1))
          : 0,
    };
  }).sort((a, b) => b.count - a.count || b.avgIntensity - a.avgIntensity);

  const topCategoryId =
    totalAnalyzed > 0 && categories[0].count > 0 ? categories[0].categoryId : null;

  const topEmotions = Array.from(emotionCounts.entries())
    .map(([emotion, count]) => ({ emotion, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    totalAnalyzed,
    unanalyzedUserMessages: unanalyzedRow.count,
    personalizationEnabled: isPersonalizationEnabled(),
    topCategoryId,
    categories,
    topEmotions,
    records,
    latestReport: getLatestPersonalizedReport(),
  };
}

export function buildPersonalizedCounselingPrompt(): string | null {
  if (!isPersonalizationEnabled()) return null;

  const overview = getAnalyticsOverview();
  if (overview.totalAnalyzed === 0 || !overview.topCategoryId) return null;

  const activeCategories = overview.categories
    .filter((c) => c.count > 0)
    .slice(0, 3)
    .map((c) => {
      const meta = getStressCategoryById(c.categoryId);
      return `${meta.label}(${c.sharePercent}%, ${c.count}회, 평균 부담도 ${c.avgIntensity}/5)`;
    })
    .join(', ');

  const emotions = overview.topEmotions
    .slice(0, 4)
    .map((e) => e.emotion)
    .join(', ');

  const recentCarePoints = overview.records
    .slice(0, 4)
    .map((r) => `- [${getStressCategoryById(r.categoryId).shortLabel}] ${r.carePoint}`)
    .join('\n');

  const topMeta = getStressCategoryById(overview.topCategoryId);

  return `\n\n[선생님의 누적 상담 패턴 참고 (내부 참고용 — 직접적인 수치나 분석 시스템 용어를 언급하지 말고 자연스럽게 공감에만 반영하세요)]
- 그동안 나눈 대화에서 주로 힘들어하신 분야: ${activeCategories}
- 자주 나타난 핵심 감정: ${emotions || '피로감'}
- 최우선 배려 포인트(${topMeta.label}): ${topMeta.counselingFocus}
- 최근 대화에서 파악된 세심한 배려 사항:
${recentCarePoints}
위 배경을 조용히 염두에 두고, 선생님을 오래 지켜봐 온 다정한 상담가처럼 맥락이 이어지는 더 깊은 위로를 건네세요.`;
}

export function getDataSummary(): DbDataSummary {
  const threadRow = db
    .prepare('SELECT COUNT(*) AS count, MAX(updated_at) AS latest FROM threads')
    .get() as { count: number; latest: string | null };
  const msgRow = db
    .prepare('SELECT COUNT(*) AS count FROM messages')
    .get() as { count: number };
  const archiveRows = db
    .prepare(
      'SELECT type, COUNT(*) AS count, MAX(created_at) AS latest FROM archive_entries GROUP BY type',
    )
    .all() as unknown as { type: string; count: number; latest: string | null }[];

  let letterCount = 0;
  let quoteCount = 0;
  let moodCount = 0;
  let latestActivityAt: string | null = threadRow.latest;

  for (const row of archiveRows) {
    if (row.type === 'letter') letterCount = row.count;
    if (row.type === 'quote') quoteCount = row.count;
    if (row.type === 'mood') moodCount = row.count;
    if (row.latest && (!latestActivityAt || row.latest > latestActivityAt)) {
      latestActivityAt = row.latest;
    }
  }

  return {
    threadCount: threadRow.count,
    messageCount: msgRow.count,
    letterCount,
    quoteCount,
    moodCount,
    latestActivityAt,
  };
}

export function exportAllData(): {
  version: number;
  exportedAt: string;
  threads: DbThread[];
  archive: DbArchiveEntry[];
  stressAnalyses: DbStressAnalysisRecord[];
} {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    threads: listThreads(),
    archive: listArchiveEntries(),
    stressAnalyses: getAnalyticsOverview().records,
  };
}

export function importBackupData(payload: {
  threads?: unknown[];
  archive?: unknown[];
}): { importedThreads: number; importedArchive: number } {
  const rawThreads = Array.isArray(payload.threads) ? payload.threads.slice(0, 200) : [];
  const rawArchive = Array.isArray(payload.archive) ? payload.archive.slice(0, 500) : [];

  let importedThreads = 0;
  let importedArchive = 0;

  db.exec('BEGIN');
  try {
    const upsertThread = db.prepare(
      `INSERT OR IGNORE INTO threads (id, title, persona_id, pinned, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const insertMsg = db.prepare(
      `INSERT OR IGNORE INTO messages (id, thread_id, role, text, created_at, seq)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );

    for (const item of rawThreads) {
      if (typeof item !== 'object' || item === null) continue;
      const t = item as Record<string, unknown>;
      const id =
        typeof t.id === 'string' && t.id.trim().length > 0 && t.id.length <= 100
          ? t.id.trim()
          : generateId('thread');
      const title =
        typeof t.title === 'string' && t.title.trim().length > 0
          ? t.title.trim().slice(0, 80)
          : '새로운 상담';
      const persona = getPersonaById(typeof t.personaId === 'string' ? t.personaId : 'empathy');
      const pinned = t.pinned === true ? 1 : 0;
      const now = new Date().toISOString();
      const createdAt = typeof t.createdAt === 'string' ? t.createdAt.slice(0, 40) : now;
      const updatedAt = typeof t.updatedAt === 'string' ? t.updatedAt.slice(0, 40) : createdAt;

      const res = upsertThread.run(id, title, persona.id, pinned, createdAt, updatedAt);
      if (Number(res.changes) > 0) {
        importedThreads += 1;
        const msgs = Array.isArray(t.messages) ? t.messages.slice(0, 300) : [];
        let seq = 1;
        for (const mRaw of msgs) {
          if (typeof mRaw !== 'object' || mRaw === null) continue;
          const m = mRaw as Record<string, unknown>;
          const role = m.role === 'user' || m.role === 'model' ? m.role : null;
          const text = typeof m.text === 'string' ? m.text.trim().slice(0, 12000) : '';
          if (!role || !text) continue;
          const msgId =
            typeof m.id === 'string' && m.id.trim().length > 0 && m.id.length <= 100
              ? m.id.trim()
              : generateId('msg');
          const mCreatedAt = typeof m.createdAt === 'string' ? m.createdAt.slice(0, 40) : now;
          insertMsg.run(msgId, id, role, text, mCreatedAt, seq++);
        }
      }
    }

    const insertArchive = db.prepare(
      `INSERT OR IGNORE INTO archive_entries
        (id, type, title, salutation, body, tomorrow_note, persona_name,
         thread_title, mood_id, mood_label, note, comfort_reply, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const item of rawArchive) {
      if (typeof item !== 'object' || item === null) continue;
      const a = item as Record<string, unknown>;
      const type = a.type;
      if (type !== 'letter' && type !== 'quote' && type !== 'mood') continue;

      const id =
        typeof a.id === 'string' && a.id.trim().length > 0 && a.id.length <= 100
          ? a.id.trim()
          : generateId(type);
      const now = new Date().toISOString();
      const createdAt = typeof a.createdAt === 'string' ? a.createdAt.slice(0, 40) : now;

      if (type === 'letter') {
        const title = typeof a.title === 'string' ? a.title.trim().slice(0, 120) : '오늘의 위로 편지';
        const salutation = typeof a.salutation === 'string' ? a.salutation.trim().slice(0, 120) : '선생님께,';
        const body = typeof a.body === 'string' ? a.body.trim().slice(0, 8000) : '';
        if (!body) continue;
        const tomorrowNote = typeof a.tomorrowNote === 'string' ? a.tomorrowNote.trim().slice(0, 500) : '';
        const personaName = typeof a.personaName === 'string' ? a.personaName.trim().slice(0, 60) : '서윤 상담가';
        const res = insertArchive.run(
          id,
          'letter',
          title,
          salutation,
          body,
          tomorrowNote,
          personaName,
          null,
          null,
          null,
          null,
          null,
          createdAt,
        );
        if (Number(res.changes) > 0) importedArchive += 1;
      } else if (type === 'quote') {
        const text = typeof a.text === 'string' ? a.text.trim().slice(0, 8000) : '';
        if (!text) continue;
        const personaName = typeof a.personaName === 'string' ? a.personaName.trim().slice(0, 60) : '서윤 상담가';
        const threadTitle = typeof a.threadTitle === 'string' ? a.threadTitle.trim().slice(0, 120) : '상담 기록';
        const res = insertArchive.run(
          id,
          'quote',
          null,
          null,
          text,
          null,
          personaName,
          threadTitle,
          null,
          null,
          null,
          null,
          createdAt,
        );
        if (Number(res.changes) > 0) importedArchive += 1;
      } else if (type === 'mood') {
        const moodId = typeof a.moodId === 'string' ? a.moodId.trim().slice(0, 40) : 'calm';
        const moodLabel = typeof a.moodLabel === 'string' ? a.moodLabel.trim().slice(0, 60) : '오늘의 마음';
        const note = typeof a.note === 'string' ? a.note.trim().slice(0, 500) : '';
        const comfortReply = typeof a.comfortReply === 'string' ? a.comfortReply.trim().slice(0, 2000) : '';
        if (!comfortReply) continue;
        const res = insertArchive.run(
          id,
          'mood',
          null,
          null,
          null,
          null,
          null,
          null,
          moodId,
          moodLabel,
          note,
          comfortReply,
          createdAt,
        );
        if (Number(res.changes) > 0) importedArchive += 1;
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { importedThreads, importedArchive };
}

export function clearAllData(): void {
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM stress_analyses').run();
    db.prepare('DELETE FROM messages').run();
    db.prepare('DELETE FROM threads').run();
    db.prepare('DELETE FROM archive_entries').run();
    db.prepare("DELETE FROM app_settings WHERE key = 'latest_ai_report'").run();
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
