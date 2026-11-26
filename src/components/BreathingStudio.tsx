import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { ASSETS, OFFBOARDING_RITUALS } from '../data/prompts';
import { EditorialImage } from './EditorialImage';

type BreathPhaseKey = 'inhale' | 'hold' | 'exhale';

interface BreathPhase {
  key: BreathPhaseKey;
  label: string;
  guidance: string;
  durationSec: number;
  scale: number;
}

const PHASES: BreathPhase[] = [
  {
    key: 'inhale',
    label: '천천히 들이마시기',
    guidance: '코로 깊고 부드럽게 숨을 채워 넣으세요.',
    durationSec: 4,
    scale: 1.18,
  },
  {
    key: 'hold',
    label: '잠시 머무르기',
    guidance: '어깨의 힘을 풀고 숨을 가만히 품어 둡니다.',
    durationSec: 4,
    scale: 1.18,
  },
  {
    key: 'exhale',
    label: '길게 내쉬기',
    guidance: '오늘 쌓인 긴장을 입으로 길게 흘려보내세요.',
    durationSec: 6,
    scale: 0.86,
  },
];

function playSoftBell(frequency: number) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.055, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.45);
    window.setTimeout(() => {
      void ctx.close();
    }, 1600);
  } catch {
    // ignore audio restrictions
  }
}

export function BreathingStudio() {
  const [isRunning, setIsRunning] = useState(false);
  const [breathState, setBreathState] = useState({
    phaseIndex: 0,
    secondsLeft: PHASES[0].durationSec,
    completedCycles: 0,
    transitionTick: 0,
  });
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [checkedRituals, setCheckedRituals] = useState<Set<string>>(new Set());

  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  const { phaseIndex, secondsLeft, completedCycles, transitionTick } = breathState;
  const currentPhase = PHASES[phaseIndex];

  useEffect(() => {
    if (!isRunning) return;

    const timer = window.setInterval(() => {
      setBreathState((prev) => {
        if (prev.secondsLeft > 1) {
          return { ...prev, secondsLeft: prev.secondsLeft - 1 };
        }
        const nextIdx = (prev.phaseIndex + 1) % PHASES.length;
        return {
          phaseIndex: nextIdx,
          secondsLeft: PHASES[nextIdx].durationSec,
          completedCycles: nextIdx === 0 ? prev.completedCycles + 1 : prev.completedCycles,
          transitionTick: prev.transitionTick + 1,
        };
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRunning]);

  useEffect(() => {
    if (!isRunning || transitionTick === 0 || !soundRef.current) return;
    const freq = phaseIndex === 0 ? 432 : phaseIndex === 1 ? 528 : 396;
    playSoftBell(freq);
  }, [transitionTick, phaseIndex, isRunning]);

  const handleToggleRun = () => {
    if (!isRunning && soundEnabled) {
      playSoftBell(432);
    }
    setIsRunning((prev) => !prev);
  };

  const handleReset = () => {
    setIsRunning(false);
    setBreathState({
      phaseIndex: 0,
      secondsLeft: PHASES[0].durationSec,
      completedCycles: 0,
      transitionTick: 0,
    });
  };

  const toggleRitual = (id: string) => {
    setCheckedRituals((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const circleScale = isRunning ? currentPhase.scale : 0.94;
  const transitionDurationMs = isRunning ? currentPhase.durationSec * 900 : 400;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <header className="border-b border-[#E4E1D8] pb-8">
        <p className="text-xs text-[#61605A]">4–4–6 이완 호흡 · 퇴근길 마음 정리</p>
        <h1 className="mt-3 font-serif text-3xl sm:text-4xl font-bold text-[#1C1C1A]">
          잠시 말을 멈추고, 숨부터 고르셔도 괜찮아요
        </h1>
        <p className="mt-3 max-w-2xl text-[15.5px] leading-[1.75] text-[#52514C]">
          종일 교실에서 목소리를 쓰고 긴장해 있던 몸은 생각보다 오래 굳어 있습니다.
          대화하기 전에 딱 세 번만 천천히 숨을 내쉬어 보세요.
        </p>
      </header>

      <div className="mt-10 grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
        {/* Left: Guided Breathing Canvas */}
        <section className="flex flex-col justify-between rounded-xl border border-[#E4E1D8] bg-white p-6 sm:p-10 lg:col-span-7">
          <div className="flex items-center justify-between gap-4 text-xs text-[#61605A]">
            <span>4초 들이마시기 · 4초 머무르기 · 6초 내쉬기</span>
            <span className="tabular-nums">완료한 호흡 {completedCycles}회</span>
          </div>

          <div className="my-10 flex flex-col items-center justify-center">
            <div className="relative flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64">
              {/* Outer serene ring */}
              <div
                aria-hidden="true"
                style={{
                  transform: `scale(${circleScale})`,
                  transition: `transform ${transitionDurationMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity 500ms ease`,
                  opacity: isRunning ? 1 : 0.72,
                }}
                className="absolute inset-4 rounded-full border border-[#1E3A2F]/20 bg-[#EDF2EF]"
              />
              {/* Inner focus core */}
              <div
                style={{
                  transform: `scale(${isRunning ? 0.82 + (circleScale - 0.86) * 0.5 : 0.88})`,
                  transition: `transform ${transitionDurationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
                }}
                className="relative flex h-40 w-40 flex-col items-center justify-center rounded-full border border-[#1E3A2F]/25 bg-white text-center shadow-sm"
              >
                <span className="font-serif text-4xl font-bold text-[#1E3A2F] tabular-nums">
                  {secondsLeft}
                </span>
                <span className="mt-1.5 text-xs font-medium text-[#52514C]">
                  {isRunning ? currentPhase.label : '준비됨'}
                </span>
              </div>
            </div>

            <p className="mt-6 text-center font-serif text-lg text-[#1C1C1A]">
              {isRunning
                ? currentPhase.guidance
                : '시작 버튼을 누르면 차분한 속도로 호흡을 안내해 드립니다.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E1D8] pt-6">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleRun}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A2F] px-5 py-2.5 text-sm font-medium text-[#F9F8F5] transition-colors hover:bg-[#162C23] whitespace-nowrap shrink-0"
              >
                {isRunning ? (
                  <>
                    <Pause className="h-4 w-4" />
                    잠시 멈추기
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    호흡 시작
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-2 rounded-lg border border-[#D8D4C9] bg-white px-4 py-2.5 text-sm font-medium text-[#1C1C1A] transition-colors hover:bg-[#F2F0EA] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
                처음으로
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E4E1D8] px-3.5 py-2 text-xs font-medium text-[#52514C] transition-colors hover:bg-[#F2F0EA] whitespace-nowrap shrink-0"
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-4 w-4 text-[#1E3A2F]" />
                  전환 종소리 켜짐
                </>
              ) : (
                <>
                  <VolumeX className="h-4 w-4" />
                  전환 종소리 꺼짐
                </>
              )}
            </button>
          </div>
        </section>

        {/* Right: Misty Forest Image + Offboarding Checklist */}
        <aside className="flex flex-col justify-between gap-8 lg:col-span-5">
          <EditorialImage
            src={ASSETS.breathingMist}
            alt="이른 새벽 안개가 고요히 내려앉은 한국 소나무 숲과 잔잔한 산중 연못"
            caption="호흡이 길어질수록 교실의 소음은 조금씩 멀어집니다."
            aspectClass="aspect-[4/3]"
          />

          <div className="border-t border-[#E4E1D8] pt-6">
            <div className="flex items-baseline justify-between">
              <h2 className="font-serif text-xl font-bold text-[#1C1C1A]">
                퇴근길 마음 내려놓기
              </h2>
              <span className="text-xs text-[#61605A] tabular-nums">
                {checkedRituals.size} / {OFFBOARDING_RITUALS.length}
              </span>
            </div>

            <div className="mt-4 divide-y divide-[#E4E1D8]">
              {OFFBOARDING_RITUALS.map((ritual) => {
                const checked = checkedRituals.has(ritual.id);
                return (
                  <button
                    key={ritual.id}
                    type="button"
                    onClick={() => toggleRitual(ritual.id)}
                    className="flex w-full items-start gap-3.5 py-4 text-left transition-colors hover:bg-[#F2F0EA]/60 focus-visible:outline-2 focus-visible:outline-[#1E3A2F]"
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                        checked
                          ? 'border-[#1E3A2F] bg-[#1E3A2F] text-[#F9F8F5]'
                          : 'border-[#C4C0B5] bg-white'
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                    </span>
                    <div>
                      <p
                        className={`text-sm font-medium ${
                          checked ? 'text-[#61605A] line-through' : 'text-[#1C1C1A]'
                        }`}
                      >
                        {ritual.title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#61605A]">
                        {ritual.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
