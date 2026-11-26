import { ArrowRight, Phone } from 'lucide-react';
import { COUNSELOR_PERSONAS, type PersonaId } from '../shared/personas';
import { TEACHER_HELPLINES } from '../data/prompts';

interface GuideSectionProps {
  onStartWithPersona: (personaId: PersonaId) => void;
}

export function GuideSection({ onStartWithPersona }: GuideSectionProps) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <header className="border-b border-[#E4E1D8] pb-8">
        <p className="text-xs text-[#61605A]">다독임 상담 안내 · 교원 지원 정보</p>
        <h1 className="mt-3 font-serif text-3xl sm:text-4xl font-bold text-[#1C1C1A]">
          선생님이 안심하고 기대어 쉴 수 있도록
        </h1>
        <p className="mt-3 max-w-2xl text-[15.5px] leading-[1.75] text-[#52514C]">
          다독임은 교실과 교무실에서 겪는 정서적 소진, 관계의 어려움, 자책감을 조용히
          털어놓을 수 있는 비공개 대화 공간입니다. 오늘의 상태에 맞는 네 명의 상담사 중
          편한 분과 대화를 시작해 보세요.
        </p>
      </header>

      {/* Four Counselors Directory */}
      <section className="mt-12">
        <h2 className="font-serif text-2xl font-bold text-[#1C1C1A]">
          01. 네 명의 상담사 소개
        </h2>
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          {COUNSELOR_PERSONAS.map((persona, index) => (
            <article
              key={persona.id}
              className="flex flex-col justify-between rounded-xl border border-[#E4E1D8] bg-white p-6"
            >
              <div>
                <p className="text-xs text-[#61605A] tabular-nums">
                  0{index + 1} · {persona.role}
                </p>
                <h3 className="mt-2 font-serif text-xl font-bold text-[#1C1C1A]">
                  {persona.name}
                </h3>
                <p className="mt-3 text-sm leading-[1.75] text-[#52514C]">
                  {persona.shortDesc}
                </p>
                <p className="mt-3 text-xs text-[#61605A]">
                  대화 분위기: {persona.voiceStyle}
                </p>
              </div>

              <div className="mt-6 border-t border-[#E4E1D8] pt-4">
                <button
                  type="button"
                  onClick={() => onStartWithPersona(persona.id)}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#1E3A2F] transition-colors hover:text-[#162C23] whitespace-nowrap"
                >
                  {persona.name}와 대화 시작하기
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Privacy & Boundaries */}
      <section className="mt-14 border-t border-[#E4E1D8] pt-10">
        <h2 className="font-serif text-2xl font-bold text-[#1C1C1A]">
          02. 백엔드 데이터 관리와 안전한 이용
        </h2>
        <dl className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-3">
          <div>
            <dt className="text-sm font-semibold text-[#1C1C1A]">
              서버 데이터베이스 자동 보관
            </dt>
            <dd className="mt-2 text-sm leading-[1.75] text-[#52514C]">
              나눈 대화와 위로 편지, 마음 날씨 기록은 앱의 백엔드 서버 데이터베이스에
              안전하게 저장됩니다. 브라우저를 닫았다가 다시 열어도 이전 상담을 이어갈 수
              있습니다.
            </dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-[#1C1C1A]">
              검색·백업·초기화 직접 관리
            </dt>
            <dd className="mt-2 text-sm leading-[1.75] text-[#52514C]">
              상담실에서는 대화 제목을 바꾸거나 상단에 고정하고 키워드로 검색할 수
              있습니다. 위로 서랍 하단에서는 전체 기록을 JSON 파일로 백업하거나 복원·삭제할
              수 있습니다.
            </dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-[#1C1C1A]">
              전문 의료·법률 상담과의 구분
            </dt>
            <dd className="mt-2 text-sm leading-[1.75] text-[#52514C]">
              다독임은 정서적 위로와 마음 정리를 돕는 AI 상담 공간입니다. 교육활동 침해
              법률 대응이나 전문 심리치료가 필요할 때는 아래 공적 지원 기관과 함께하세요.
            </dd>
          </div>
        </dl>
      </section>

      {/* Verified Helplines */}
      <section className="mt-14 border-t border-[#E4E1D8] pt-10">
        <h2 className="font-serif text-2xl font-bold text-[#1C1C1A]">
          03. 전문 교원 치유 및 위기 상담 기관
        </h2>
        <p className="mt-2 text-sm text-[#61605A]">
          혼자 감당하기 어려운 사건이나 깊은 고통이 이어질 때는 꼭 전문가의 손을 잡으시길 바랍니다.
        </p>

        <div className="mt-6 divide-y divide-[#E4E1D8] border-t border-b border-[#E4E1D8]">
          {TEACHER_HELPLINES.map((line) => (
            <div
              key={line.number}
              className="grid grid-cols-1 gap-4 py-6 md:grid-cols-12 md:items-center"
            >
              <div className="md:col-span-4">
                <h3 className="font-serif text-lg font-bold text-[#1C1C1A]">
                  {line.name}
                </h3>
                <p className="mt-1 text-xs text-[#61605A]">{line.hours}</p>
              </div>
              <p className="text-sm leading-relaxed text-[#52514C] md:col-span-5">
                {line.description}
              </p>
              <div className="md:col-span-3 md:text-right">
                <a
                  href={`tel:${line.number.replace(/[^0-9]/g, '')}`}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#D8D4C9] bg-white px-4 py-2 font-serif text-base font-bold text-[#1E3A2F] tabular-nums transition-colors hover:bg-[#EDF2EF] whitespace-nowrap"
                >
                  <Phone className="h-4 w-4" strokeWidth={1.75} />
                  {line.number}
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
