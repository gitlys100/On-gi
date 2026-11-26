import type { ArchiveEntry, ChatThread } from '../types/counseling';

const LEGACY_THREADS_KEY = 'dadogim_threads_v1';
const LEGACY_ARCHIVE_KEY = 'dadogim_archive_v1';

export function createClientTempId(prefix: string): string {
  return `${prefix}_tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function readLegacyLocalBackup(): {
  threads: ChatThread[];
  archive: ArchiveEntry[];
} | null {
  try {
    const rawThreads = window.localStorage.getItem(LEGACY_THREADS_KEY);
    const rawArchive = window.localStorage.getItem(LEGACY_ARCHIVE_KEY);
    if (!rawThreads && !rawArchive) return null;

    const threads = rawThreads ? (JSON.parse(rawThreads) as ChatThread[]) : [];
    const archive = rawArchive ? (JSON.parse(rawArchive) as ArchiveEntry[]) : [];

    // Only migrate threads that actually contain a user message, or any archive entries
    const meaningfulThreads = Array.isArray(threads)
      ? threads.filter((t) => Array.isArray(t.messages) && t.messages.some((m) => m.role === 'user'))
      : [];
    const validArchive = Array.isArray(archive) ? archive : [];

    if (meaningfulThreads.length === 0 && validArchive.length === 0) {
      clearLegacyLocalBackup();
      return null;
    }

    return { threads: meaningfulThreads, archive: validArchive };
  } catch {
    return null;
  }
}

export function clearLegacyLocalBackup(): void {
  try {
    window.localStorage.removeItem(LEGACY_THREADS_KEY);
    window.localStorage.removeItem(LEGACY_ARCHIVE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function formatKoreanDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return '오늘';
  }
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

export function formatKoreanTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ko-KR', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatKoreanFullDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;
}
