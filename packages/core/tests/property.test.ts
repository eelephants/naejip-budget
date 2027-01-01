/* 속성(불변식) 테스트 — 계단식 한도 로직의 경계값 버그를 랜덤 탐색으로 잡는다 */
import test from "node:test";
import assert from "node:assert/strict";
import { RULESETS, computeBudget, computeDsr } from "../src/index.ts";
import type { BudgetInput, BudgetResult, RegionKey, Ruleset, RulesetId } from "../src/index.ts";

const MAN = 10_000;
const EOK = 100_000_000;
const ITER = 300;
const EPS = 1e-6;
const SIDES: readonly RegionKey[] = ["reg", "non"];

/* 결정적 PRNG (mulberry32) — 실패 재현 가능 */
function mulberry32(seed: number): () => number {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInput(rnd: () => number): BudgetInput {
  const gross = Math.round((0.2 + rnd() * 2.3) * EOK); // 2천 ~ 2.5억
  return {
    seed: Math.round(rnd() * 10 * EOK),
    gross,
    net: Math.round(gross * (0.75 + rnd() * 0.15)),
    netWorth: Math.round(rnd() * 8 * EOK),
    houses: Math.floor(rnd() * 3),
    firstTime: rnd() < 0.5,
    newlywed: rnd() < 0.5,
    children: Math.floor(rnd() * 4),
    bornAfter23: rnd() < 0.3,
    living: Math.round((50 + rnd() * 350) * MAN),
    loanRate: 2 + rnd() * 4,
    loanYears: 10 + Math.floor(rnd() * 31),
    isMetro: rnd() < 0.7,
    priceReg: Math.round((1 + rnd() * 29) * EOK),
    priceNon: Math.round((1 + rnd() * 29) * EOK),
    costRate: rnd() * 3,
    dsrRate: 3 + rnd() * 3,
    dsrYears: 10 + Math.floor(rnd() * 31),
    creditRate: 4 + rnd() * 6,
    useStress: rnd() < 0.8,
    existingDebtMonthly: Math.round(rnd() * 300 * MAN),
    solo: (["N", "over30", "under30"] as const)[Math.floor(rnd() * 3)],
  };
}

const eachRuleset = (fn: (R: Ruleset, id: RulesetId) => void): void => {
  for (const id of Object.keys(RULESETS) as RulesetId[]) fn(RULESETS[id], id);
};

test("P1: 세후소득 증가 → 최종 예산은 감소하지 않는다 (자격 불변 조건)", () => {
  eachRuleset((R, id) => {
    const rnd = mulberry32(11 + id.length);
    for (let i = 0; i < ITER; i++) {
      const a = randomInput(rnd);
      const b: BudgetInput = { ...a, net: a.net + Math.round((10 + rnd() * 200) * MAN) * 12 };
      const ra = computeBudget(a, R);
      const rb = computeBudget(b, R);
      for (const k of SIDES) {
        assert.ok(
          rb.s8[k].budget >= ra.s8[k].budget - EPS,
          `[${id}] iter=${i} region=${k}: net↑인데 budget↓ (${ra.s8[k].budget} → ${rb.s8[k].budget})\ninput=${JSON.stringify(a)}`
        );
      }
    }
  });
});

test("P2: 같은 매매가면 규제지역 예산 ≤ 비규제지역 예산", () => {
  eachRuleset((R, id) => {
    const rnd = mulberry32(23);
    for (let i = 0; i < ITER; i++) {
      const a = randomInput(rnd);
      a.priceNon = a.priceReg;
      const r = computeBudget(a, R);
      assert.ok(
        r.s8.reg.budget <= r.s8.non.budget + EPS,
        `[${id}] iter=${i}: 규제 예산 > 비규제 예산 (${r.s8.reg.budget} > ${r.s8.non.budget})\ninput=${JSON.stringify(a)}`
      );
    }
  });
});

test("P3: 종잣돈 증가 → 최종 예산은 감소하지 않는다", () => {
  eachRuleset((R, id) => {
    const rnd = mulberry32(37);
    for (let i = 0; i < ITER; i++) {
      const a = randomInput(rnd);
      const b: BudgetInput = { ...a, seed: a.seed + Math.round(rnd() * 2 * EOK) };
      const ra = computeBudget(a, R);
      const rb = computeBudget(b, R);
      for (const k of SIDES) {
        assert.ok(
          rb.s8[k].budget >= ra.s8[k].budget - EPS,
          `[${id}] iter=${i} region=${k}: seed↑인데 budget↓\ninput=${JSON.stringify(a)}`
        );
      }
    }
  });
});

test("P4: 대출액·예산은 음수/NaN이 없고, 예산 = 가용종잣돈 + 대출", () => {
  eachRuleset((R, id) => {
    const rnd = mulberry32(53);
    for (let i = 0; i < ITER; i++) {
      const a = randomInput(rnd);
      const r = computeBudget(a, R);
      for (const k of SIDES) {
        const s = r.s8[k];
        assert.ok(s.loan >= 0 && Number.isFinite(s.loan), `[${id}] loan invalid: ${s.loan}`);
        assert.ok(Number.isFinite(s.budget), `[${id}] budget invalid`);
        assert.ok(Math.abs(s.budget - (s.availSeed + s.loan)) < 1, `[${id}] budget != availSeed+loan`);
        assert.ok(r.dsr[k].ratio >= 0 && Number.isFinite(r.dsr[k].ratio), `[${id}] dsr invalid`);
      }
    }
  });
});

test("P5: 디딤돌 소득 경계값 (단독가구 6,000만원)", () => {
  const base: Omit<BudgetInput, "gross"> = {
    seed: 2 * EOK, netWorth: 2 * EOK, houses: 0,
    firstTime: false, newlywed: false, children: 0, bornAfter23: false,
    net: 5000 * MAN, living: 200 * MAN, loanRate: 4, loanYears: 30, isMetro: true,
    priceReg: 4.5 * EOK, priceNon: 4.5 * EOK, costRate: 2,
    dsrRate: 4.5, dsrYears: 30, creditRate: 6, useStress: true, existingDebtMonthly: 0,
  };
  eachRuleset((R, id) => {
    assert.equal(computeBudget({ ...base, gross: 6000 * MAN }, R).loanType, "didim", `[${id}] 6,000만원은 디딤돌 가능`);
    assert.equal(computeBudget({ ...base, gross: 6000 * MAN + 1 }, R).didimOK, false, `[${id}] 6,000만원 초과는 디딤돌 불가`);
  });
});

test("P6: 현행 주담대 시가별 절대한도 (6억/4억/2억)", () => {
  const R = RULESETS["2026-08"];
  const base: Omit<BudgetInput, "priceReg"> = {
    seed: 12 * EOK, netWorth: 12 * EOK, houses: 0,
    firstTime: false, newlywed: false, children: 0, bornAfter23: false,
    gross: 3 * EOK, net: 2.4 * EOK, living: 200 * MAN, loanRate: 4, loanYears: 30, isMetro: true,
    costRate: 0, dsrRate: 4.5, dsrYears: 30, creditRate: 6, useStress: true, existingDebtMonthly: 0,
    priceNon: EOK,
  };
  // 소득·LTV 여유가 충분한 프로필에서 절대한도가 상한이 되는지 확인 (규제지역 LTV 40%)
  const at = (p: number): number => computeBudget({ ...base, priceReg: p }, R).s8.reg.loan;
  assert.equal(at(14 * EOK), Math.min(14 * EOK * 0.4, 6 * EOK)); // 5.6억 (LTV가 먼저 걸림)
  assert.equal(at(15 * EOK), 6 * EOK); // 6억 캡
  assert.equal(at(20 * EOK), 4 * EOK); // 4억 캡
  assert.equal(at(26 * EOK), 2 * EOK); // 2억 캡
});

test("P7: 현행 2주택 이상은 규제지역·수도권 대출 0", () => {
  const R = RULESETS["2026-08"];
  const input: BudgetInput = {
    seed: 5 * EOK, netWorth: 5 * EOK, houses: 2,
    firstTime: false, newlywed: false, children: 0, bornAfter23: false,
    gross: 1.5 * EOK, net: 1.2 * EOK, living: 200 * MAN, loanRate: 4, loanYears: 30, isMetro: true,
    priceReg: 8 * EOK, priceNon: 8 * EOK, costRate: 2,
    dsrRate: 4.5, dsrYears: 30, creditRate: 6, useStress: true, existingDebtMonthly: 0,
  };
  const r = computeBudget(input, R);
  assert.equal(r.s8.reg.loan, 0);
  assert.equal(r.s8.non.loan, 0); // 수도권 비규제도 금지
  const rural = computeBudget({ ...input, isMetro: false }, R);
  assert.ok(rural.s8.non.loan > 0); // 지방 비규제는 LTV 60%로 가능
});

test("P8: 2026-10 보금자리론 결혼페널티 완화 (신혼 맞벌이 1인 7,000만원 경계)", () => {
  const base: BudgetInput = {
    seed: 2 * EOK, gross: 1.2 * EOK, net: 1.0 * EOK, netWorth: 6 * EOK, houses: 0,
    firstTime: false, newlywed: true, children: 0, bornAfter23: false,
    living: 200 * MAN, loanRate: 4, loanYears: 30, isMetro: true,
    priceReg: 5.5 * EOK, priceNon: 5.5 * EOK, costRate: 2,
    dsrRate: 4.5, dsrYears: 30, creditRate: 6, useStress: true, existingDebtMonthly: 0,
  };
  const R = RULESETS["2026-10"];
  assert.equal(computeBudget({ ...base, grossLower: 7000 * MAN }, R).loanType, "bogeum");
  assert.equal(computeBudget({ ...base, grossLower: 7000 * MAN + 1 }, R).bogeumOK, false);
  assert.equal(computeBudget({ ...base, grossLower: 7000 * MAN, newlywed: false }, R).bogeumOK, false);
  assert.equal(computeBudget({ ...base }, R).bogeumOK, false, "grossLower 생략(외벌이) → 합산 기준");
  assert.equal(computeBudget({ ...base, grossLower: 5000 * MAN }, RULESETS["2026-08"]).bogeumOK, false, "이전 룰셋은 미적용");
});

test("P10: 2026-11 디딤돌 결혼페널티 완화 (신혼 맞벌이 신청인 1인 6,000만원 경계)", () => {
  const base: BudgetInput = {
    seed: 2 * EOK, gross: 1.2 * EOK, net: 1.0 * EOK, netWorth: 2 * EOK, houses: 0,
    firstTime: false, newlywed: true, children: 0, bornAfter23: false,
    living: 200 * MAN, loanRate: 4, loanYears: 30, isMetro: true,
    priceReg: 5.5 * EOK, priceNon: 5.5 * EOK, costRate: 2,
    dsrRate: 4.5, dsrYears: 30, creditRate: 6, useStress: true, existingDebtMonthly: 0,
  };
  const R = RULESETS["2026-11"];
  assert.equal(computeBudget({ ...base, grossLower: 6000 * MAN }, R).loanType, "didim");
  assert.equal(computeBudget({ ...base, grossLower: 6000 * MAN + 1 }, R).didimOK, false);
  assert.equal(computeBudget({ ...base, grossLower: 6000 * MAN, newlywed: false }, R).didimOK, false);
  assert.equal(computeBudget({ ...base }, R).didimOK, false, "grossLower 생략(외벌이) → 합산 기준");
  assert.equal(computeBudget({ ...base, grossLower: 6000 * MAN, netWorth: 5.2 * EOK }, R).didimOK, false, "순자산 요건 유지");
  assert.equal(computeBudget({ ...base, grossLower: 5000 * MAN }, RULESETS["2026-10"]).didimOK, false, "이전 룰셋은 미적용");
});

test("P9: 2026-10 스트레스 DSR — 수도권·규제 3.0 / 지방 0.75 / 신용 1억 초과만 1.5", () => {
  const R = RULESETS["2026-10"];
  const base: BudgetInput = {
    seed: 1 * EOK, gross: 1.5 * EOK, net: 1.2 * EOK, netWorth: 1 * EOK, houses: 0,
    firstTime: false, newlywed: false, children: 0, bornAfter23: false,
    living: 200 * MAN, loanRate: 4, loanYears: 30, isMetro: false,
    priceReg: 6 * EOK, priceNon: 6 * EOK, costRate: 2,
    dsrRate: 4.5, dsrYears: 30, creditRate: 6, useStress: true, existingDebtMonthly: 0,
  };
  const r = computeBudget(base, R);
  assert.equal(r.dsr.reg.rate, 7.5);
  assert.equal(r.dsr.non.rate, 5.25);
  assert.equal(computeBudget({ ...base, isMetro: true }, R).dsr.non.rate, 7.5);
  assert.equal(computeBudget({ ...base, useStress: false }, R).dsr.reg.rate, 4.5);
  // 부족분(신용대출) 1억 이하 → 가산 없음, 초과 → +1.5
  const small = computeBudget({ ...base, priceNon: 5 * EOK }, R).dsr.non;
  assert.ok(small.credit > 0 && small.credit <= EOK && small.creditRate === 6, `credit=${small.credit} rate=${small.creditRate}`);
  const big = computeBudget({ ...base, priceNon: 9 * EOK }, R).dsr.non;
  assert.ok(big.credit > EOK && big.creditRate === 7.5, `credit=${big.credit} rate=${big.creditRate}`);
});

test("P11: 2027-01 순자산 5.39억 경계와 40세 미만 생애최초 취득세 감면 300만원", () => {
  const base: BudgetInput = {
    seed: 2 * EOK, gross: 6000 * MAN, net: 5000 * MAN, netWorth: 5.39 * EOK, houses: 0,
    firstTime: true, newlywed: false, children: 0, bornAfter23: false,
    living: 200 * MAN, loanRate: 4, loanYears: 30, isMetro: true,
    priceReg: 4.5 * EOK, priceNon: 4.5 * EOK, costRate: 2,
    dsrRate: 4.5, dsrYears: 30, creditRate: 6, useStress: true, existingDebtMonthly: 0,
  };
  const R = RULESETS["2027-01"];
  const cost = (i: BudgetInput, r: Ruleset): number => computeBudget(i, r).s8.reg.cost;
  assert.equal(computeBudget(base, R).didimOK, true);
  assert.equal(computeBudget({ ...base, netWorth: 5.39 * EOK + 1 }, R).didimOK, false);
  assert.equal(computeBudget(base, RULESETS["2026-11"]).didimOK, false, "이전 룰셋은 5.11억 유지");
  assert.equal(cost(base, R), 700 * MAN);
  assert.equal(cost({ ...base, under40: true }, R), 600 * MAN);
  assert.equal(cost({ ...base, under40: true, firstTime: false }, R), 900 * MAN, "생애최초가 아니면 감면 없음");
  assert.equal(cost({ ...base, under40: true }, RULESETS["2026-11"]), 700 * MAN, "이전 룰셋은 200만원 한도");
});

test("P12: 생애최초 취득세 감면은 12억원 이하 주택에만 적용", () => {
  const input: BudgetInput = {
    seed: 10 * EOK, gross: 1.5 * EOK, net: 1.2 * EOK, netWorth: 10 * EOK, houses: 0,
    firstTime: true, under40: true, newlywed: false, children: 0, bornAfter23: false,
    living: 200 * MAN, loanRate: 4, loanYears: 30, isMetro: true,
    priceReg: 12 * EOK, priceNon: 12 * EOK + MAN, costRate: 2,
    dsrRate: 4.5, dsrYears: 30, creditRate: 6, useStress: true, existingDebtMonthly: 0,
  };
  const r = computeBudget(input, RULESETS["2027-01"]);
  assert.equal(r.s8.reg.cost, 2100 * MAN, "12억원 정확히는 감면 적용");
  assert.equal(r.s8.non.cost, ((12 * EOK + MAN) * 2) / 100, "12억원 초과는 감면 없음");
});

/* ---- 2027-01 원문 대조 정정분 ---- */
const J27 = RULESETS["2027-01"];
const rich: BudgetInput = {
  seed: 5 * EOK, gross: 1.5 * EOK, net: 1.2 * EOK, netWorth: 6 * EOK, houses: 0,
  firstTime: true, newlywed: false, children: 0, bornAfter23: false,
  living: 200 * MAN, loanRate: 4, loanYears: 30, isMetro: true,
  priceReg: 7 * EOK, priceNon: 7 * EOK, costRate: 2,
  dsrRate: 4.5, dsrYears: 30, creditRate: 6, useStress: true, existingDebtMonthly: 0,
};

test("P13: 생애최초 일반 주담대 LTV — 수도권·규제지역 70%, 지방 비규제 80%", () => {
  const r = computeBudget(rich, J27);
  assert.equal(r.loanType, "general");
  assert.equal(Math.round(r.s8.reg.loan), 490_000_000);
  assert.equal(r.s8.non.ltvUsed, 0.7);
  assert.equal(computeBudget({ ...rich, isMetro: false }, J27).s8.non.ltvUsed, 0.8);
  assert.equal(computeBudget({ ...rich, firstTime: false }, J27).s8.reg.loan, 7 * EOK * 0.4);
  assert.equal(computeBudget(rich, RULESETS["2026-11"]).s8.reg.ltvUsed, 0.4, "이전 룰셋은 그대로");
});

test("P14: 기존 집을 팔지 않는 1주택자는 수도권·규제지역 대출 0", () => {
  const one = { ...rich, houses: 1, firstTime: false };
  const r = computeBudget(one, J27);
  assert.equal(r.s8.reg.loan, 0);
  assert.equal(r.s8.non.loan, 0);
  assert.ok(computeBudget({ ...one, isMetro: false }, J27).s8.non.loan > 0);
});

test("P15: 수도권·규제지역 일반 주담대는 만기 30년 초과분을 쓰지 않는다", () => {
  const at = (years: number, isMetro: boolean): BudgetResult => computeBudget({ ...rich, dsrYears: years, isMetro }, J27);
  assert.equal(at(40, true).dsr.reg.mPmt, at(30, true).dsr.reg.mPmt);
  assert.ok(at(40, false).dsr.non.mPmt < at(30, false).dsr.non.mPmt, "지방은 제한 없음");
  const q = { loan: 3 * EOK, rate: 4, gross: 9000 * MAN, existingDebtMonthly: 0, useStress: true };
  assert.equal(computeDsr({ ...q, years: 40, metroOrReg: true }, J27).maxLoan, computeDsr({ ...q, years: 30, metroOrReg: true }, J27).maxLoan);
  assert.ok(computeDsr({ ...q, years: 40, metroOrReg: false }, J27).maxLoan > computeDsr({ ...q, years: 30, metroOrReg: false }, J27).maxLoan);
});

test("P16: 보금자리론 자녀별 소득, 생애최초 한도 4.2억, 규제지역 LTV 차감", () => {
  const b: BudgetInput = { ...rich, firstTime: false, priceReg: 6 * EOK, priceNon: 6 * EOK };
  const ok = (children: number, gross: number): boolean => computeBudget({ ...b, children, gross }, J27).bogeumOK;
  assert.equal(ok(1, 9000 * MAN), true);
  assert.equal(ok(1, 9000 * MAN + 1), false);
  assert.equal(ok(2, 1 * EOK), true);
  assert.equal(ok(2, 1 * EOK + 1), false);
  const over = computeBudget({ ...b, children: 1, gross: 9000 * MAN }, J27);
  assert.equal(over.loanType, "bogeum");
  assert.equal(over.s8.reg.ltvUsed, 0.6, "연소득 7천 초과는 규제지역 60%");
  assert.equal(over.s8.non.ltvUsed, 0.7);
  assert.equal(computeBudget({ ...b, gross: 7000 * MAN }, J27).s8.reg.ltvUsed, 0.7, "실수요자 제외");
  const first = computeBudget({ ...b, firstTime: true, gross: 7000 * MAN }, J27);
  assert.equal(first.s8.reg.ltvUsed, 0.7, "생애최초 제외");
  assert.equal(first.bogeumStandalone, 4.2 * EOK);
});

test("P17: 신생아특례 소득 — 외벌이 1.3억, 맞벌이 합산 2억·각자 1.3억", () => {
  const ok = (gross: number, grossLower?: number): boolean =>
    computeBudget({ ...rich, netWorth: 3 * EOK, children: 1, bornAfter23: true, gross, grossLower }, J27).newbornOK;
  assert.equal(ok(1.3 * EOK), true);
  assert.equal(ok(1.3 * EOK + 1), false);
  assert.equal(ok(2 * EOK, 0.7 * EOK), true);
  assert.equal(ok(2 * EOK, 0.7 * EOK - 1), false, "한 명이 1.3억 초과");
  assert.equal(ok(2 * EOK + 2, 1 * EOK), false);
});

test("P18: 디딤돌 미혼 단독세대주 — 30세 이상 3억·1.5억(생애최초 2억), 30세 미만 제외", () => {
  const s: BudgetInput = { ...rich, netWorth: 2 * EOK, seed: 2 * EOK, gross: 5000 * MAN, net: 4400 * MAN, living: 100 * MAN, solo: "over30", priceReg: 3 * EOK, priceNon: 4 * EOK };
  const r = computeBudget(s, J27);
  assert.equal(r.loanType, "didim");
  assert.equal(r.didimLimit, 2 * EOK);
  assert.equal(r.priceCap, 3 * EOK);
  assert.equal(computeBudget({ ...s, firstTime: false }, J27).didimLimit, 1.5 * EOK);
  assert.equal(r.s8.non.appliedType, "bogeum", "3억 초과 6억 이하는 보금자리론");
  assert.equal(r.s8.non.policyExceeded, false);
  assert.equal(computeBudget({ ...s, solo: "under30" }, J27).didimOK, false);
  assert.equal(computeBudget({ ...s, solo: "under30", newlywed: true }, J27).didimOK, true, "신혼이면 단독세대주 요건을 보지 않는다");
});

test("P19: 디딤돌 집값 상한을 넘는 6억 이하 주택은 보금자리론으로 계산", () => {
  const d: BudgetInput = { ...rich, firstTime: false, netWorth: 2 * EOK, seed: 3 * EOK, gross: 6000 * MAN, net: 5200 * MAN, living: 100 * MAN, priceReg: 5.5 * EOK, priceNon: 6 * EOK + 1 };
  const r = computeBudget(d, J27);
  assert.equal(r.loanType, "didim");
  assert.equal(r.s8.reg.appliedType, "bogeum");
  assert.equal(r.s8.reg.ltvUsed, 0.7);
  assert.equal(r.s8.non.appliedType, "general", "6억 초과는 일반 주담대");
  assert.equal(computeBudget({ ...d, priceReg: 5 * EOK }, J27).s8.reg.appliedType, "didim");
  assert.equal(computeBudget(d, RULESETS["2026-11"]).s8.reg.appliedType, "general", "이전 룰셋은 그대로");
});

test("P20: 디딤돌·신생아특례 생애최초는 지방 비규제지역만 LTV 80%", () => {
  const d: BudgetInput = { ...rich, isMetro: false, netWorth: 1 * EOK, seed: 0.7 * EOK, gross: 6000 * MAN, net: 5200 * MAN, living: 100 * MAN, priceReg: 3 * EOK, priceNon: 3 * EOK, costRate: 0 };
  const r = computeBudget(d, J27);
  assert.equal(r.loanType, "didim");
  assert.equal(r.s8.non.ltvUsed, 0.8);
  assert.equal(Math.round(r.s8.non.loan), 240_000_000);
  assert.equal(r.s5.non.parts?.e, 0, "보금자리 추가분은 합계 70%를 넘지 않는다");
  assert.equal(r.s8.reg.ltvUsed, 0.7);
  assert.equal(computeBudget({ ...d, isMetro: true }, J27).s8.non.ltvUsed, 0.7);
  assert.equal(computeBudget({ ...d, firstTime: false }, J27).s8.non.ltvUsed, 0.7);
  const nb = computeBudget({ ...d, children: 1, bornAfter23: true }, J27);
  assert.equal(nb.loanType, "newborn");
  assert.equal(nb.s8.non.ltvUsed, 0.8);
});
