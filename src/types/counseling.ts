import type { PersonaId } from '../shared/personas';
import type { StressCategoryId } from '../shared/stressCategories';

export type AppSection = 'counseling' | 'analytics' | 'breathing' | 'drawer' | 'guide';

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
}

export interface ChatThread {
  id: string;
  title: string;
  personaId: PersonaId;
  pinned?: boolean;
  topCategoryId?: StressCategoryId | null;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export type ArchiveItemType = 'letter' | 'quote' | 'mood';

export interface ComfortLetterEntry {
  id: string;
  type: 'letter';
  title: string;
  salutation: string;
  body: string;
  tomorrowNote: string;
  personaName: string;
  createdAt: string;
}

export interface SavedQuoteEntry {
  id: string;
  type: 'quote';
  text: string;
  personaName: string;
  threadTitle: string;
  createdAt: string;
}

export interface MoodCheckEntry {
  id: string;
  type: 'mood';
  moodId: string;
  moodLabel: string;
  note: string;
  comfortReply: string;
  createdAt: string;
}

export type ArchiveEntry = ComfortLetterEntry | SavedQuoteEntry | MoodCheckEntry;

export interface DataSummary {
  threadCount: number;
  messageCount: number;
  letterCount: number;
  quoteCount: number;
  moodCount: number;
  latestActivityAt: string | null;
}

export interface StressAnalysisRecord {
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

export interface CategoryStat {
  categoryId: StressCategoryId;
  count: number;
  sharePercent: number;
  avgIntensity: number;
}

export interface EmotionStat {
  emotion: string;
  count: number;
}

export interface PersonalizedInsightReport {
  headline: string;
  patternNarrative: string;
  strengthNote: string;
  counselorStrategy: string;
  suggestedTopics: string[];
  generatedAt: string;
  basedOnCount: number;
}

export interface AnalyticsOverview {
  totalAnalyzed: number;
  unanalyzedUserMessages: number;
  personalizationEnabled: boolean;
  topCategoryId: StressCategoryId | null;
  categories: CategoryStat[];
  topEmotions: EmotionStat[];
  records: StressAnalysisRecord[];
  latestReport: PersonalizedInsightReport | null;
}
