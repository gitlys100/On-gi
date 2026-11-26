import { useEffect, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import type { ComfortLetterEntry } from '../types/counseling';
import { formatKoreanFullDate } from '../lib/storage';

interface LetterModalProps {
  letter: ComfortLetterEntry | null;
  onClose: () => void;
  onOpenDrawer?: () => void;
}

export function LetterModal({ letter, onClose, onOpenDrawer }: LetterModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!letter) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [letter, onClose]);

  if (!letter) return null;

  const paragraphs = letter.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const handleCopy = async () => {
    const fullText = `${letter.title}\n\n${letter.salutation}\n\n${letter.body}\n\n내일을 위한 한 문장: ${letter.tomorrowNote}\n\n— ${letter.personaName} 드림`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="comfort-letter-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1C1A]/45 p-4 sm:p-6 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto sanctuary-scroll rounded-xl border border-[#DDD9CE] bg-[#FCFBF8] p-6 sm:p-10 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E1D8] pb-5">
          <div>
            <p className="text-xs text-[#61605A]">
              {formatKoreanFullDate(letter.createdAt)} · {letter.personaName} 보냄
            </p>
            <h2
              id="comfort-letter-title"
              className="mt-2 font-serif text-2xl sm:text-3xl font-bold text-[#1C1C1A]"
            >
              {letter.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="편지 닫기"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#61605A] transition-colors hover:bg-[#EFECE4] hover:text-[#1C1C1A]"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-7 space-y-5 font-serif text-[16px] leading-[1.9] text-[#2A2A27]">
          <p className="font-bold text-[#1E3A2F]">{letter.salutation}</p>
          {paragraphs.map((para, index) => (
            <p key={index} className="whitespace-pre-line">
              {para}
            </p>
          ))}
        </div>

        <div className="mt-8 border-t border-b border-[#E4E1D8] py-5">
          <p className="text-xs font-medium text-[#61605A]">내일을 위한 작은 문장</p>
          <p className="mt-2 font-serif text-lg leading-relaxed text-[#1E3A2F]">
            “{letter.tomorrowNote}”
          </p>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#61605A]">
            이 편지는 위로 서랍에 자동으로 보관되었습니다.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D8D4C9] bg-white px-4 py-2 text-sm font-medium text-[#1C1C1A] transition-colors hover:bg-[#F2F0EA] whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#1E3A2F]" />
                  복사됨
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  편지 복사
                </>
              )}
            </button>
            {onOpenDrawer && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDrawer();
                }}
                className="rounded-lg bg-[#1E3A2F] px-4 py-2 text-sm font-medium text-[#F9F8F5] transition-colors hover:bg-[#162C23] whitespace-nowrap shrink-0"
              >
                위로 서랍에서 보기
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
