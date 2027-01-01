/* =========================================================
 * 예산 계산 엔진 — 순수 함수 (input, ruleset) => result
 * DOM/규제 데이터에 의존하지 않아 Node 테스트에서 그대로 사용한다.
 * ========================================================= */

import { EOK } from "./rulesets.ts";
import type { RegionKey, Ruleset } from "./rulesets.ts";

/** 생애최초 취득세 감면 대상 주택의 취득 당시 가액 상한 (지방세특례제한법 제36조의3) */
export const FIRST_TIME_TAX_PRICE_MAX = 12 * EOK;

export type LoanType = "newborn" | "didim" | "bogeum" | "general";

/** 미혼 단독세대주 여부: N 아님 / over30 만 30세 이상 / under30 만 30세 미만 */
export type SoloStatus = "N" | "over30" | "under30";

/** 금액은 모두 원 단위, 이율은 % 단위 */
export interface BudgetInput {
  seed: number;
  gross: number;
  /** 맞벌이 부부 중 낮은 쪽 연소득 (결혼페널티 완화 판정용). 외벌이·단독이면 생략 → gross */
  grossLower?: number;
  net: number;
  netWorth: number;
  houses: number;
  firstTime: boolean;
  /** 매수인이 취득일 기준 40세 미만인지 (생애최초 취득세 감면 한도 판정용). 생략 → 일반 한도 */
  under40?: boolean;
  newlywed: boolean;
  children: number;
  bornAfter23: boolean;
  /** 월 생활비 */
  living: number;
  loanRate: number;
  loanYears: number;
  /** 비규제지역 시나리오도 수도권인지 */
  isMetro: boolean;
  priceReg: number;
  priceNon: number;
  /** 부대비용률 (취득세·중개보수 등, 매매가 대비 %) */
  costRate: number;
  dsrRate: number;
  dsrYears: number;
  creditRate: number;
  useStress: boolean;
  existingDebtMonthly: number;
  /** 미혼 단독세대주 (디딤돌 요건 판정용). 생략·"N" → 해당 없음 */
  solo?: SoloStatus;
}

export interface Step5 {
  ltv: number;
  /** 종잣돈÷(1-LTV)-종잣돈 */
  ltvCap: number;
  amt: number;
  /** 디딤돌 + 보금자리 추가분 분해 (디딤돌 대상만) */
  parts: { d: number; e: number } | null;
}

export interface Step6 extends Step5 {
  budgetBefore: number;
  loanWithCap: number;
  budgetCap: number;
  effLtv: number;
}

export interface Step8 {
  price: number;
  loan: number;
  appliedType: LoanType;
  ltvUsed: number;
  cost: number;
  availSeed: number;
  budget: number;
  ok: boolean;
  shortfall: number;
  policyExceeded: boolean;
}

export interface DsrCheck {
  price: number;
  loan: number;
  appliedType: LoanType;
  mPmt: number;
  credit: number;
  cPmt: number;
  existing: number;
  /** 스트레스 가산 반영 주담대·신용대출 적용금리(%) */
  rate: number;
  creditRate: number;
  tot: number;
  monthlyGross: number;
  ratio: number;
  pass: boolean;
}

export type ByRegion<T> = Record<RegionKey, T>;

export interface BudgetResult {
  ruleset: Ruleset["id"];
  seed: number;
  gross: number;
  net: number;
  netWorth: number;
  houses: number;
  firstTime: boolean;
  newlywed: boolean;
  children: number;
  bornAfter23: boolean;
  netWorthOK: boolean;
  newbornOK: boolean;
  didimOK: boolean;
  bogeumOK: boolean;
  loanType: LoanType;
  isPolicy: boolean;
  monthlyNet: number;
  living: number;
  pay: number;
  months: number;
  affordable: number;
  conservative: number;
  didimLimit: number;
  bogeumStandalone: number;
  bogeumExtra: number;
  amtNewborn: number;
  amtDidim: number;
  amtDidimExtra: number;
  amtBogeum: number;
  amtGeneral: number;
  priceCap: number;
  s5: ByRegion<Step5>;
  s6: ByRegion<Step6>;
  s8: ByRegion<Step8>;
  dsr: ByRegion<DsrCheck>;
  stressOn: boolean;
}

/** 결혼페널티 판정용 낮은 쪽 소득 — 맞벌이(둘 다 소득 有)만 대상, 외벌이·단독은 합산 그대로 */
export const lowerEarner = (a: number, b: number): number => (a > 0 && b > 0 ? Math.min(a, b) : a + b);

function pmt(monthlyRate: number, months: number, principal: number): number {
  if (principal <= 0) return 0;
  if (monthlyRate <= 0) return principal / months;
  const k = Math.pow(1 + monthlyRate, months);
  return (principal * monthlyRate * k) / (k - 1);
}

export interface DsrQuickInput {
  /** 주담대 원금 */
  loan: number;
  /** 연 % (스트레스 가산 전) */
  rate: number;
  years: number;
  /** 세전 연소득 */
  gross: number;
  existingDebtMonthly: number;
  /** 수도권·규제지역이면 true, 지방이면 false */
  metroOrReg: boolean;
  useStress: boolean;
}

export interface DsrQuick {
  /** 스트레스 가산 반영 적용금리(%) */
  rate: number;
  mPmt: number;
  tot: number;
  ratio: number;
  pass: boolean;
  /** 같은 조건에서 DSR 40%를 채우는 주담대 최대 원금 */
  maxLoan: number;
}

/** 수도권·규제지역 일반 주담대는 최장 만기를 넘겨 넣어도 상한으로 계산한다 */
export const termYears = (years: number, metroOrReg: boolean, R: Ruleset): number =>
  metroOrReg && R.metroMaxYears !== null ? Math.min(years, R.metroMaxYears) : years;

/** 대출액을 정해 놓고 DSR을 보는 단독 계산 (주담대 + 기존부채, 신용대출 없음) — dsrCheck와 같은 상환식·가산금리 */
export function computeDsr(q: DsrQuickInput, R: Ruleset): DsrQuick {
  const rate = q.rate + (q.useStress && R.stress.metro > 0 ? (q.metroOrReg ? R.stress.metro : R.stress.local) : 0);
  const mr = rate / 100 / 12;
  const months = termYears(q.years, q.metroOrReg, R) * 12;
  const mPmt = pmt(mr, months, q.loan);
  const tot = mPmt + q.existingDebtMonthly;
  const monthlyGross = q.gross / 12;
  const ratio = monthlyGross > 0 ? tot / monthlyGross : 0;
  const room = Math.max(monthlyGross * 0.4 - q.existingDebtMonthly, 0);
  const maxLoan = months <= 0 ? 0 : mr > 0 ? (room * (1 - Math.pow(1 + mr, -months))) / mr : room * months;
  return { rate, mPmt, tot, ratio, pass: ratio <= 0.4, maxLoan };
}

export function computeBudget(input: BudgetInput, R: Ruleset): BudgetResult {
  const { seed, gross, net, houses } = input;
  const noHouse = houses === 0;
  const isMetro = !!input.isMetro;

  /* ---- 2단계: 정책대출 자격 (소득 + 순자산 요건) ---- */
  const netWorthOK = input.netWorth <= R.netWorthCap; // 기금대출(신생아·디딤돌) 자산요건

  // 맞벌이면 합산 상한과 각자 상한을 함께 보고, 외벌이는 각자 상한만 적용
  const higherEarner = input.grossLower !== undefined && input.grossLower < gross ? gross - input.grossLower : gross;
  const newbornIncomeOK = gross <= R.newbornIncomeMax && (R.newbornEachMax === null || higherEarner <= R.newbornEachMax);
  const newbornOK = noHouse && input.bornAfter23 && newbornIncomeOK && netWorthOK;
  // 미혼 단독세대주 요건은 신혼·자녀가 없을 때만 의미가 있다
  const solo: SoloStatus = R.didimSolo && !input.newlywed && input.children === 0 ? (input.solo ?? "N") : "N";
  const didimSolo = solo === "over30" ? R.didimSolo : null;
  const didimOK =
    noHouse &&
    netWorthOK &&
    solo !== "under30" &&
    (gross <= 0.6 * EOK ||
      (gross <= 0.7 * EOK && (input.firstTime || input.children >= 2)) ||
      (gross <= 0.85 * EOK && input.newlywed) ||
      (input.newlywed && R.didimSpouseMax !== null && (input.grossLower ?? gross) <= R.didimSpouseMax));
  const bogeumOK =
    noHouse &&
    (gross <= 0.7 * EOK ||
      (input.children >= 3 && gross <= 1.0 * EOK) ||
      (input.children === 2 && gross <= R.bogeum.income2) ||
      (input.newlywed && gross <= 0.85 * EOK) ||
      (input.children === 1 && gross <= R.bogeum.income1) ||
      (input.newlywed && R.bogeumSpouseMax !== null && (input.grossLower ?? gross) <= R.bogeumSpouseMax));

  const loanType: LoanType = newbornOK ? "newborn" : didimOK ? "didim" : bogeumOK ? "bogeum" : "general";
  const isPolicy = loanType === "newborn" || loanType === "didim";

  /* ---- 3단계: 소득 기준 감당가능 대출액 ---- */
  const monthlyNet = net / 12;
  const pay = Math.max(monthlyNet - input.living, 0);
  const months = input.loanYears * 12;
  const mr = input.loanRate / 100 / 12;
  const affordable =
    mr > 0 ? (pay * (Math.pow(1 + mr, months) - 1)) / (mr * Math.pow(1 + mr, months)) : pay * months;
  const conservative = pay * (isPolicy ? 150 : 120);

  /* ---- 4단계: 대출 종류별 한도 ---- */
  const didimLimit =
    input.children >= 2 || input.newlywed
      ? R.didimLimit.multi
      : input.firstTime
        ? (didimSolo ?? R.didimLimit).first
        : (didimSolo ?? R.didimLimit).base;
  const bogeumStandalone = Math.max(
    input.children >= 3 ? R.bogeum.limit.multi : R.bogeum.limit.base,
    input.firstTime ? R.bogeum.limit.first : 0,
  );
  const bogeumExtra = Math.max(bogeumStandalone - didimLimit, 0); // 디딤돌 한도 초과분의 보금자리 추가 조달

  const A = conservative;
  const amtNewborn = loanType === "newborn" ? Math.min(A, R.newbornLimit) : 0;
  const amtDidim = loanType === "didim" ? Math.min(A, didimLimit) : 0;
  const amtDidimExtra =
    loanType === "didim" ? (A > didimLimit + bogeumExtra ? bogeumExtra : Math.max(A - amtDidim, 0)) : 0;
  const amtBogeum = loanType === "bogeum" ? Math.min(A, bogeumStandalone) : 0;
  const amtGeneral = A;

  const capApplies = (region: RegionKey): boolean =>
    !!R.capByPrice && (region === "reg" || isMetro);

  const generalLtvOf = (region: RegionKey): number => {
    if (houses >= 2) {
      return region === "reg" ? R.multiHouseLtv.reg : isMetro ? R.multiHouseLtv.metroNon : R.multiHouseLtv.non;
    }
    if (houses === 1 && R.oneHouseMetroBan && (region === "reg" || isMetro)) return 0; // 처분조건부는 0채로 입력받는다
    if (noHouse && input.firstTime && R.firstTimeLtv) {
      return region === "reg" ? R.firstTimeLtv.reg : isMetro ? R.firstTimeLtv.metroNon : R.firstTimeLtv.non;
    }
    return R.generalLtv[region];
  };

  /** 보금자리론 LTV — 규제지역은 생애최초·실수요자가 아니면 차감 */
  const bogeumLtvOf = (region: RegionKey): number =>
    region === "reg" && !input.firstTime && gross > R.bogeum.exemptIncome ? R.bogeum.regLtv : R.policyLtv[region];
  /** 디딤돌·신생아특례 LTV — 생애최초는 지방 비규제지역만 우대 */
  const fundLtvOf = (region: RegionKey): number =>
    input.firstTime && region === "non" && !isMetro && R.policyFirstTimeLocalLtv !== null
      ? R.policyFirstTimeLocalLtv
      : R.policyLtv[region];
  const ltvRoom = (ltv: number): number => (ltv >= 1 ? Infinity : seed / (1 - ltv) - seed);

  /* ---- 5단계: 지역별 LTV ---- */
  function step5(region: RegionKey): Step5 {
    const ltv =
      loanType === "general" ? generalLtvOf(region) : loanType === "bogeum" ? bogeumLtvOf(region) : fundLtvOf(region);
    const ltvCap = ltvRoom(ltv);
    let amt: number;
    let parts: Step5["parts"] = null;
    if (loanType === "newborn") {
      amt = Math.min(amtNewborn, ltvCap);
    } else if (loanType === "didim") {
      const d = Math.min(ltvCap, amtDidim);
      const e = Math.max(Math.min(ltvRoom(bogeumLtvOf(region)) - d, amtDidimExtra), 0); // 추가분은 보금자리론 LTV까지만
      amt = d + e;
      parts = { d, e };
    } else if (loanType === "bogeum") {
      amt = Math.min(ltvCap, amtBogeum);
    } else {
      amt = Math.min(ltvCap, amtGeneral);
      if (capApplies(region)) amt = Math.min(amt, 6 * EOK); // 가격 미정 단계 → 최대 6억
    }
    return { ltv, ltvCap, amt, parts };
  }

  /* ---- 6단계: 정책대출 매매가 한도 ---- */
  const priceCap =
    loanType === "newborn"
      ? 9 * EOK
      : loanType === "didim"
        ? input.newlywed || input.children >= 2
          ? 6 * EOK
          : (didimSolo?.priceMax ?? 5 * EOK)
        : loanType === "bogeum"
          ? 6 * EOK
          : Infinity;

  function step6(region: RegionKey): Step6 {
    const s5 = step5(region);
    const budgetBefore = seed + s5.amt;
    const loanWithCap = priceCap === Infinity ? s5.amt : Math.min(priceCap * s5.ltv, s5.amt);
    const budgetCap = Math.min(budgetBefore, priceCap);
    return {
      ltv: s5.ltv,
      ltvCap: s5.ltvCap,
      amt: s5.amt,
      parts: s5.parts,
      budgetBefore,
      loanWithCap,
      budgetCap,
      effLtv: budgetCap > 0 ? loanWithCap / budgetCap : 0,
    };
  }

  /* ---- 부대비용: 매매가 × 부대비용률 − 생애최초 취득세 감면 ---- */
  function sideCost(price: number): number {
    if (price <= 0) return 0;
    let cost = (price * input.costRate) / 100;
    if (input.firstTime && price <= FIRST_TIME_TAX_PRICE_MAX) cost -= Math.min(input.under40 ? R.firstTimeTaxCut.under40 : R.firstTimeTaxCut.base, cost); // 생애최초 취득세 감면
    return Math.max(cost, 0);
  }

  /* ---- 7~8단계: 희망 매매가 기준 최종 예산 ---- */
  function step8(region: RegionKey): Step8 {
    const price = region === "reg" ? input.priceReg : input.priceNon;
    const s5 = step5(region);
    let loan: number;
    let appliedType: LoanType;
    let ltvUsed: number;
    if (loanType !== "general" && price <= priceCap && price > 0) {
      ltvUsed = s5.ltv;
      loan = Math.min(s5.amt, price * ltvUsed);
      if (s5.parts) {
        const d = Math.min(s5.parts.d, price * ltvUsed);
        loan = d + Math.max(Math.min(s5.parts.e, price * bogeumLtvOf(region) - d), 0);
      }
      appliedType = loanType;
    } else if (R.bogeumAbovePriceCap && loanType === "didim" && bogeumOK && price > priceCap && price <= 6 * EOK) {
      // 디딤돌 집값 상한(5억, 단독세대주 3억)을 넘어도 6억까지는 보금자리론으로 이어진다
      ltvUsed = bogeumLtvOf(region);
      loan = Math.min((conservative * 120) / 150, bogeumStandalone, price * ltvUsed);
      appliedType = "bogeum";
    } else {
      ltvUsed = generalLtvOf(region);
      const adjGeneral = isPolicy ? (conservative * 120) / 150 : conservative;
      loan = Math.min(price * ltvUsed, adjGeneral);
      // capApplies가 이미 capByPrice 존재를 확인하지만, 좁히기 위해 함께 검사한다.
      if (capApplies(region) && R.capByPrice) loan = Math.min(loan, R.capByPrice(price));
      appliedType = "general";
    }
    const cost = sideCost(price);
    const availSeed = seed - cost; // 가용 종잣돈 = 종잣돈 − 부대비용
    const budget = availSeed + loan;
    return {
      price,
      loan,
      appliedType,
      ltvUsed,
      cost,
      availSeed,
      budget,
      ok: price > 0 && price <= budget,
      shortfall: Math.max(price - budget, 0),
      policyExceeded: appliedType === "general" && loanType !== "general" && price > priceCap,
    };
  }

  /* ---- DSR 점검 (기존부채 포함, 스트레스 금리는 지역·대출종류별 가산) ---- */
  const stressOn = !!input.useStress && R.stress.metro > 0;

  function dsrCheck(region: RegionKey): DsrCheck {
    const s8 = step8(region);
    const credit = s8.shortfall;
    const metroOrReg = region === "reg" || isMetro;
    const rate = input.dsrRate + (stressOn ? (metroOrReg ? R.stress.metro : R.stress.local) : 0);
    const creditRate = input.creditRate + (stressOn && credit > R.stress.creditMin ? R.stress.credit : 0);
    const years = s8.appliedType === "general" ? termYears(input.dsrYears, metroOrReg, R) : input.dsrYears;
    const mPmt = pmt(rate / 100 / 12, years * 12, s8.loan);
    const cPmt = (credit / 5 + credit * (creditRate / 100)) / 12;
    const tot = mPmt + cPmt + input.existingDebtMonthly;
    const monthlyGross = gross / 12;
    const ratio = monthlyGross > 0 ? tot / monthlyGross : 0;
    return {
      price: s8.price,
      loan: s8.loan,
      appliedType: s8.appliedType,
      mPmt,
      credit,
      cPmt,
      existing: input.existingDebtMonthly,
      rate,
      creditRate,
      tot,
      monthlyGross,
      ratio,
      pass: ratio <= 0.4,
    };
  }

  return {
    ruleset: R.id,
    seed,
    gross,
    net,
    netWorth: input.netWorth,
    houses,
    firstTime: input.firstTime,
    newlywed: input.newlywed,
    children: input.children,
    bornAfter23: input.bornAfter23,
    netWorthOK,
    newbornOK,
    didimOK,
    bogeumOK,
    loanType,
    isPolicy,
    monthlyNet,
    living: input.living,
    pay,
    months,
    affordable,
    conservative,
    didimLimit,
    bogeumStandalone,
    bogeumExtra,
    amtNewborn,
    amtDidim,
    amtDidimExtra,
    amtBogeum,
    amtGeneral,
    priceCap,
    s5: { reg: step5("reg"), non: step5("non") },
    s6: { reg: step6("reg"), non: step6("non") },
    s8: { reg: step8("reg"), non: step8("non") },
    dsr: { reg: dsrCheck("reg"), non: dsrCheck("non") },
    stressOn,
  };
}
