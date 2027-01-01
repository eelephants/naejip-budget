/* =========================================================
 * 규제 룰셋 — 날짜 키 데이터
 * 계산 엔진(calc.ts)은 (input, ruleset) => result 순수 함수이며,
 * 규제 변경은 이 파일에 새 룰셋을 추가하는 것으로 흡수한다.
 * ========================================================= */

export const EOK = 100_000_000;

/** 규제지역 / 비규제지역 두 시나리오 키 */
export type RegionKey = "reg" | "non";

export type RulesetId = "2024-07" | "2026-08" | "2026-10" | "2026-11" | "2027-01";

export interface Ruleset {
  id: RulesetId;
  name: string;
  /** 신생아특례 부부합산 소득 상한 */
  newbornIncomeMax: number;
  newbornLimit: number;
  didimLimit: { multi: number; first: number; base: number };
  /** 기금대출(디딤돌·신생아) 순자산 요건 */
  netWorthCap: number;
  /** LTV — 무주택/처분조건부 1주택 */
  policyLtv: Record<RegionKey, number>;
  generalLtv: Record<RegionKey, number>;
  /** LTV — 2주택 이상 보유세대 */
  multiHouseLtv: { reg: number; non: number; metroNon: number };
  /** 주담대 시가별 절대한도. 해당 규제가 없던 시점은 null */
  capByPrice: ((price: number) => number) | null;
  /** 스트레스 DSR 가산금리(%p) — 주담대는 수도권·규제지역(metro)/지방(local) 차등,
   *  신용대출은 잔액이 creditMin 초과일 때만 가산 */
  stress: { metro: number; local: number; credit: number; creditMin: number };
  /** 보금자리론 신혼 맞벌이 결혼페널티 완화: 합산 기준 초과여도 부부 중 1인 소득이 이 값 이하면 가능. 없던 시점은 null */
  bogeumSpouseMax: number | null;
  /** 디딤돌 신혼 맞벌이 결혼페널티 완화: 합산 기준 초과여도 신청인 1인 소득이 이 값 이하면 가능. 없던 시점은 null */
  didimSpouseMax: number | null;
  /** 생애최초 취득세 감면 한도 — 일반 / 취득일 기준 40세 미만 */
  firstTimeTaxCut: { base: number; under40: number };
  /** 생애최초 일반 주담대 LTV. null이면 generalLtv와 구분하지 않음(과거 룰셋) */
  firstTimeLtv: { reg: number; metroNon: number; non: number } | null;
  /** 기존 집을 팔지 않는 1주택자의 추가 구입 주담대를 수도권·규제지역에서 막는지 */
  oneHouseMetroBan: boolean;
  /** 수도권·규제지역 일반 주담대 최장 만기(년). null이면 제한 없음 */
  metroMaxYears: number | null;
  /** 신생아특례 외벌이 소득 상한이자 맞벌이 각자의 상한. null이면 합산 상한(newbornIncomeMax)만 본다 */
  newbornEachMax: number | null;
  /** 보금자리론 소득 상한(자녀수별)·한도·규제지역 LTV */
  bogeum: {
    income1: number;
    income2: number;
    limit: { base: number; multi: number; first: number };
    /** 규제지역 LTV — 생애최초·실수요자(연소득 exemptIncome 이하)는 policyLtv 유지 */
    regLtv: number;
    exemptIncome: number;
  };
  /** 디딤돌 미혼 단독세대주 요건 (만 30세 미만은 대상 제외). null이면 미구분 */
  didimSolo: { priceMax: number; base: number; first: number } | null;
  /** 디딤돌·신생아특례 생애최초의 지방 비규제지역 LTV. null이면 policyLtv와 구분하지 않음 */
  policyFirstTimeLocalLtv: number | null;
  /** 디딤돌 집값 상한을 넘어도 6억 이하이고 자격이 되면 일반 주담대 대신 보금자리론으로 계산하는지 */
  bogeumAbovePriceCap: boolean;
  /** 의무 적용 여부 (해제는 미적용 시와의 비교용) */
  stressForced: boolean;
}

/** 2026.11까지의 룰셋은 배포 당시 계산을 그대로 재현한다 (값 정정은 2027-01부터) */
const BOGEUM_BEFORE: Ruleset["bogeum"] = {
  income1: 0.8 * EOK,
  income2: 0.9 * EOK,
  limit: { base: 3.6 * EOK, multi: 4 * EOK, first: 3.6 * EOK },
  regLtv: 0.7,
  exemptIncome: 0.7 * EOK,
};

export const RULESETS: Record<RulesetId, Ruleset> = {
  /* 강의 원본 기준 (월부 내마기초 예산표가 작성된 2024년 7월 시점 규제) */
  "2024-07": {
    id: "2024-07",
    name: "2024.7 기준 (강의 과제용)",
    newbornIncomeMax: 1.3 * EOK,
    newbornLimit: 5 * EOK,
    didimLimit: { multi: 4 * EOK, first: 3 * EOK, base: 2.5 * EOK },
    netWorthCap: 4.69 * EOK, // 2024 기준
    policyLtv: { reg: 0.7, non: 0.7 },
    generalLtv: { reg: 0.5, non: 0.7 },
    multiHouseLtv: { reg: 0.3, non: 0.6, metroNon: 0.6 },
    capByPrice: null, // 시가별 절대한도 없음
    stress: { metro: 0, local: 0, credit: 0, creditMin: 0 },
    bogeumSpouseMax: null,
    didimSpouseMax: null,
    firstTimeTaxCut: { base: 2_000_000, under40: 2_000_000 },
    firstTimeLtv: null,
    oneHouseMetroBan: false,
    metroMaxYears: null,
    newbornEachMax: null,
    bogeum: BOGEUM_BEFORE,
    didimSolo: null,
    policyFirstTimeLocalLtv: null,
    bogeumAbovePriceCap: false,
    stressForced: false,
  },

  /* 현행 규제 (6.27 대책 + 10.15 대책 반영, 2026.8 기준) */
  "2026-08": {
    id: "2026-08",
    name: "현행 규제 반영 (2026.8)",
    newbornIncomeMax: 2.0 * EOK, // 맞벌이 한시 완화 기준(부부합산 2억 수준)
    newbornLimit: 4 * EOK, // '25.6.28~ 5억 → 4억
    didimLimit: { multi: 3.2 * EOK, first: 2.4 * EOK, base: 2 * EOK }, // 4→3.2, 3→2.4, 2.5→2
    netWorthCap: 5.11 * EOK, // 2026 기준, 매년 변동
    policyLtv: { reg: 0.7, non: 0.7 }, // 기금대출 LTV 유지
    generalLtv: { reg: 0.4, non: 0.7 }, // 10.15 대책: 규제지역 70→40%
    multiHouseLtv: { reg: 0, non: 0.6, metroNon: 0 }, // 규제지역·수도권 추가구입 주담대 금지
    capByPrice: (p) => (p <= 15 * EOK ? 6 * EOK : p <= 25 * EOK ? 4 * EOK : 2 * EOK),
    stress: { metro: 1.5, local: 1.5, credit: 1.5, creditMin: 0 }, // 당시 계산기 기준: 일괄 +1.5%p
    bogeumSpouseMax: null,
    didimSpouseMax: null,
    firstTimeTaxCut: { base: 2_000_000, under40: 2_000_000 },
    firstTimeLtv: null,
    oneHouseMetroBan: false,
    metroMaxYears: null,
    newbornEachMax: null,
    bogeum: BOGEUM_BEFORE,
    didimSolo: null,
    policyFirstTimeLocalLtv: null,
    bogeumAbovePriceCap: false,
    stressForced: true,
  },

  /* 현행 규제 (2026.10 기준) — 2026-08 대비 변경분
   * - 스트레스 DSR: 10.15 대책 수도권·규제지역 주담대 하한 3.0%p, 지방 주담대 1.5%p × 적용비율 50%('27.6월 말까지 유지),
   *   신용대출은 잔액 1억 초과분만 1.5%p
   * - 8.13 대책 후속: 보금자리론 신혼 맞벌이는 부부 중 1인 연소득 7천 이하면 가능 ('26.10.19 신청분~) */
  "2026-10": {
    id: "2026-10",
    name: "현행 규제 반영 (2026.10)",
    newbornIncomeMax: 2.0 * EOK,
    newbornLimit: 4 * EOK,
    didimLimit: { multi: 3.2 * EOK, first: 2.4 * EOK, base: 2 * EOK },
    netWorthCap: 5.11 * EOK,
    policyLtv: { reg: 0.7, non: 0.7 },
    generalLtv: { reg: 0.4, non: 0.7 },
    multiHouseLtv: { reg: 0, non: 0.6, metroNon: 0 },
    capByPrice: (p) => (p <= 15 * EOK ? 6 * EOK : p <= 25 * EOK ? 4 * EOK : 2 * EOK),
    stress: { metro: 3.0, local: 0.75, credit: 1.5, creditMin: 1 * EOK },
    bogeumSpouseMax: 0.7 * EOK,
    didimSpouseMax: null,
    firstTimeTaxCut: { base: 2_000_000, under40: 2_000_000 },
    firstTimeLtv: null,
    oneHouseMetroBan: false,
    metroMaxYears: null,
    newbornEachMax: null,
    bogeum: BOGEUM_BEFORE,
    didimSolo: null,
    policyFirstTimeLocalLtv: null,
    bogeumAbovePriceCap: false,
    stressForced: true,
  },

  /* 현행 규제 (2026.11 기준) — 2026-10 대비 변경분
   * - 디딤돌·버팀목 신혼 맞벌이 결혼페널티 완화: 신혼가구(혼인신고 7년 이내 또는 결혼 예정일이 접수일로부터 3개월 이내)는
   *   기존 신혼 기준(디딤돌 부부합산 8.5천만원)을 초과해도 신청인 1인 연소득이 6천만원 이하이면 신청 가능
   *   (신청인은 매매계약 매수인, 순자산·금리는 부부합산 기준)
   * - 근거: 주택도시기금 공지 "기금대출 신혼부부 소득요건 합리화 관련 안내"(2026.10.16)
   *   https://nhuf.molit.go.kr/FP/FP08/FP0804/FP080402.jsp?id=3&mode=S&articleId=1316
   * - 시행일: 2026.10.19 */
  "2026-11": {
    id: "2026-11",
    name: "현행 규제 반영 (2026.11)",
    newbornIncomeMax: 2.0 * EOK,
    newbornLimit: 4 * EOK,
    didimLimit: { multi: 3.2 * EOK, first: 2.4 * EOK, base: 2 * EOK },
    netWorthCap: 5.11 * EOK,
    policyLtv: { reg: 0.7, non: 0.7 },
    generalLtv: { reg: 0.4, non: 0.7 },
    multiHouseLtv: { reg: 0, non: 0.6, metroNon: 0 },
    capByPrice: (p) => (p <= 15 * EOK ? 6 * EOK : p <= 25 * EOK ? 4 * EOK : 2 * EOK),
    stress: { metro: 3.0, local: 0.75, credit: 1.5, creditMin: 1 * EOK },
    bogeumSpouseMax: 0.7 * EOK,
    didimSpouseMax: 0.6 * EOK,
    firstTimeTaxCut: { base: 2_000_000, under40: 2_000_000 },
    firstTimeLtv: null,
    oneHouseMetroBan: false,
    metroMaxYears: null,
    newbornEachMax: null,
    bogeum: BOGEUM_BEFORE,
    didimSolo: null,
    policyFirstTimeLocalLtv: null,
    bogeumAbovePriceCap: false,
    stressForced: true,
  },

  /* 현행 규제 (2027.1 기준) — 2026-11 대비 변경분
   * - 기금 구입자금대출(디딤돌·신생아특례) 순자산 기준 5.11억 → 5.39억 ('27.1.1 이후 신규 접수분)
   *   근거: 주택도시기금 공지 "기금대출 순자산 기준 변경 안내"(2026.12.15)
   *   https://nhuf.molit.go.kr/FP/FP08/FP0804/FP080402.jsp?id=3&mode=S&articleId=1325
   * - 40세 미만 생애최초 취득세 감면 한도 200만 → 300만원
   *   근거: 지방세특례제한법 제36조의3 제1항제1호바목 (법률 제22178호, 2026.12.31 개정, 2027.1.1 시행)
   * 원문 대조로 정정한 값 (시행은 그 이전, 이전 룰셋은 재현용으로 그대로 둠)
   * - 생애최초 일반 주담대 LTV 수도권·규제지역 70% / 지방 비규제 80%, 기존 집을 팔지 않는 1주택자는 수도권·규제지역 0%,
   *   수도권·규제지역 주담대 만기 30년 이내. 근거: 금융위 https://www.fsc.go.kr/no010101/84824 , /87222
   * - 보금자리론 1자녀 9천만원·2자녀 이상 1억원, 생애최초 한도 4.2억, 규제지역 LTV 10%p 차감(생애최초·실수요자 제외)
   *   근거: 한국주택금융공사 https://bank.hf.go.kr/IBMN01M002
   * - 신생아특례 외벌이 1.3억(맞벌이 합산 2억이되 각자 1.3억 이하), 디딤돌 만 30세 이상 미혼 단독세대주 3억·60㎡ 이하 주택, 한도 1.5억(생애최초 2억)
   *   근거: 주택도시기금 https://nhuf.molit.go.kr 상품 안내 FP05030801, FP05030101 */
  "2027-01": {
    id: "2027-01",
    name: "현행 규제 반영 (2027.1)",
    newbornIncomeMax: 2.0 * EOK,
    newbornLimit: 4 * EOK,
    didimLimit: { multi: 3.2 * EOK, first: 2.4 * EOK, base: 2 * EOK },
    netWorthCap: 5.39 * EOK,
    policyLtv: { reg: 0.7, non: 0.7 },
    generalLtv: { reg: 0.4, non: 0.7 },
    multiHouseLtv: { reg: 0, non: 0.6, metroNon: 0 },
    capByPrice: (p) => (p <= 15 * EOK ? 6 * EOK : p <= 25 * EOK ? 4 * EOK : 2 * EOK),
    stress: { metro: 3.0, local: 0.75, credit: 1.5, creditMin: 1 * EOK },
    bogeumSpouseMax: 0.7 * EOK,
    didimSpouseMax: 0.6 * EOK,
    firstTimeTaxCut: { base: 2_000_000, under40: 3_000_000 },
    firstTimeLtv: { reg: 0.7, metroNon: 0.7, non: 0.8 },
    oneHouseMetroBan: true,
    metroMaxYears: 30,
    newbornEachMax: 1.3 * EOK,
    bogeum: {
      income1: 0.9 * EOK,
      income2: 1.0 * EOK,
      limit: { base: 3.6 * EOK, multi: 4 * EOK, first: 4.2 * EOK },
      regLtv: 0.6,
      exemptIncome: 0.7 * EOK,
    },
    policyFirstTimeLocalLtv: 0.8,
    bogeumAbovePriceCap: true,
    didimSolo: { priceMax: 3 * EOK, base: 1.5 * EOK, first: 2 * EOK },
    stressForced: true,
  },
};

export interface RegionGroup {
  label: string;
  /** 조정대상지역·투기과열지구 효력 시작일 (계약분 기준) */
  regDate: string;
  /** 토지거래허가구역 효력 시작일 */
  tohuDate: string;
  items: string[];
}

/* 규제지역·토지거래허가구역 — 규제지역 시행일과 토허 시행일을 분리해서 관리 */
export const REGIONS: RegionGroup[] = [
  {
    label: "서울특별시 — 전역 (25개 구 전체)",
    regDate: "2025-10-16",
    tohuDate: "2025-10-20",
    items: ["강남구","강동구","강북구","강서구","관악구","광진구","구로구","금천구","노원구","도봉구","동대문구","동작구","마포구","서대문구","서초구","성동구","성북구","송파구","양천구","영등포구","용산구","은평구","종로구","중구","중랑구"],
  },
  {
    label: "경기도 — 12개 지역",
    regDate: "2025-10-16",
    tohuDate: "2025-10-20",
    items: ["과천시","광명시","성남시 분당구","성남시 수정구","성남시 중원구","수원시 영통구","수원시 장안구","수원시 팔달구","안양시 동안구","용인시 수지구","의왕시","하남시"],
  },
  {
    label: "경기도 — 추가 지정",
    regDate: "2026-07-01",
    tohuDate: "2026-07-05",
    items: ["화성시 동탄", "용인시 기흥구", "구리시"],
  },
];
