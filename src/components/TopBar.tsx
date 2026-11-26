import type { AppSection } from '../types/counseling';

interface TopBarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onStartNewCounseling: () => void;
}

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'counseling', label: '상담실' },
  { id: 'analytics', label: '데이터 분석' },
  { id: 'breathing', label: '마음 호흡' },
  { id: 'drawer', label: '위로 서랍' },
  { id: 'guide', label: '상담 안내' },
];

export function TopBar({
  activeSection,
  onSelectSection,
  onStartNewCounseling,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E4E1D8] bg-[#F9F8F5]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('counseling')}
          className="font-serif text-xl font-bold tracking-tight text-[#1C1C1A] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A2F]"
        >
          다독임
        </button>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav
          aria-label="주요 메뉴"
          className="flex items-center gap-5 sm:gap-7 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative py-2 text-sm whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A2F] ${
                  isActive
                    ? 'font-semibold text-[#1E3A2F]'
                    : 'font-medium text-[#61605A] hover:text-[#1C1C1A]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#1E3A2F]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onStartNewCounseling}
            className="rounded-lg bg-[#1E3A2F] px-4 py-2 text-xs sm:text-sm font-medium text-[#F9F8F5] transition-colors duration-150 hover:bg-[#162C23] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A2F]"
          >
            새 상담 시작
          </button>
        </div>
      </div>
    </header>
  );
}
