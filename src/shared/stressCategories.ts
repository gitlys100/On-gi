export type StressCategoryId =
  | 'complaint'
  | 'admin'
  | 'teaching'
  | 'guidance'
  | 'colleague'
  | 'burnout';

export interface StressCategoryMeta {
  id: StressCategoryId;
  shortLabel: string;
  label: string;
  description: string;
  barColor: string;
  counselingFocus: string;
  quickStartPrompt: string;
}

export const STRESS_CATEGORIES: StressCategoryMeta[] = [
  {
    id: 'complaint',
    shortLabel: '민원',
    label: '학부모 민원',
    description: '학부모 연락, 과도한 요구, 오해와 항의 등 소통 과정에서의 심리적 압박',
    barColor: '#8C4A3E',
    counselingFocus:
      '선생님의 방어적 죄책감을 덜어주고, 부당한 요구와 교사로서의 경계를 안전하게 구분할 수 있도록 편들어 줍니다.',
    quickStartPrompt:
      '학부모 민원 때문에 마음이 계속 쓰이고 긴장이 풀리지 않아요. 이 부담을 조금 내려놓고 싶어요.',
  },
  {
    id: 'admin',
    shortLabel: '업무',
    label: '행정·공문 업무',
    description: '과도한 공문 처리, 생기부·보고서 마감, 본질 외 행정 업무로 인한 과부하',
    barColor: '#5B6457',
    counselingFocus:
      '끝없는 업무량 앞에서 느끼는 무력감을 타당화하고, 오늘 당장 완벽하지 않아도 괜찮은 선을 함께 찾아줍니다.',
    quickStartPrompt:
      '수업보다 행정과 공문 업무에 치여서 숨이 막혀요. 머릿속을 좀 정리하고 싶어요.',
  },
  {
    id: 'teaching',
    shortLabel: '수업',
    label: '수업·평가 준비',
    description: '수업 설계 부담, 진도와 평가, 학생들의 낮은 참여도로 인한 피로',
    barColor: '#1E3A2F',
    counselingFocus:
      '모든 수업이 완벽해야 한다는 압박을 낮추고, 선생님이 이미 쏟아온 진심과 준비의 가치를 따뜻하게 짚어줍니다.',
    quickStartPrompt:
      '수업 준비와 평가 부담이 커서 교실에 들어가는 게 점점 버겁게 느껴져요.',
  },
  {
    id: 'guidance',
    shortLabel: '생활지도',
    label: '생활지도·학생',
    description: '학급 내 갈등, 문제 행동 지도, 훈육 후 남는 자책감과 소진',
    barColor: '#3D5668',
    counselingFocus:
      '학생을 향한 책임감과 한계 사이의 갈등을 깊이 이해하며, 훈육 뒤 찾아오는 자책감을 부드럽게 풀어줍니다.',
    quickStartPrompt:
      '아이들 생활지도 과정에서 감정이 많이 소모되었고, 내가 잘하고 있는 건지 자책이 들어요.',
  },
  {
    id: 'colleague',
    shortLabel: '관계',
    label: '동료·조직 관계',
    description: '동료 교사와의 업무 분담 갈등, 관리자와의 소통 어려움, 교무실 고립감',
    barColor: '#7A6855',
    counselingFocus:
      '학교 조직 안에서 느끼는 외로움과 억울함에 귀 기울이고, 정서적 안전지대가 되어 줍니다.',
    quickStartPrompt:
      '학교 안에서 동료나 관리자와의 관계 때문에 마음이 외롭고 지쳐요.',
  },
  {
    id: 'burnout',
    shortLabel: '소진',
    label: '정서 소진·번아웃',
    description: '원인을 콕 집기 어려운 깊은 피로, 감정노동 누적, 의욕 저하와 무력감',
    barColor: '#6D525E',
    counselingFocus:
      '해결이나 변화를 재촉하지 않고, 지친 몸과 마음이 온전히 쉴 수 있도록 여백 있는 위로를 건넵니다.',
    quickStartPrompt:
      '특별한 한 가지 일보다 그동안 쌓인 피로가 한꺼번에 몰려와서 아무 기운이 없어요.',
  },
];

export const VALID_STRESS_CATEGORY_IDS = new Set<StressCategoryId>(
  STRESS_CATEGORIES.map((c) => c.id),
);

export function isStressCategoryId(value: unknown): value is StressCategoryId {
  return (
    typeof value === 'string' &&
    VALID_STRESS_CATEGORY_IDS.has(value as StressCategoryId)
  );
}

export function getStressCategoryById(id: string): StressCategoryMeta {
  return STRESS_CATEGORIES.find((c) => c.id === id) ?? STRESS_CATEGORIES[5];
}
