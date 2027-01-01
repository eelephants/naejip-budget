/* 골든 테스트 케이스 10개 — 금액은 모두 원 단위 */

import type { BudgetInput, RulesetId } from "../src/index.ts";

const MAN = 10_000;
const EOK = 100_000_000;

const base: BudgetInput = {
  seed: 1.9 * EOK,
  gross: 8445 * MAN,
  net: 7488 * MAN,
  netWorth: 1.9 * EOK,
  houses: 0,
  firstTime: true,
  newlywed: true,
  children: 0,
  bornAfter23: false,
  living: 200 * MAN,
  loanRate: 4.0,
  loanYears: 30,
  isMetro: true,
  priceReg: 10 * EOK,
  priceNon: 10 * EOK,
  costRate: 2.0,
  dsrRate: 4.5,
  dsrYears: 30,
  creditRate: 6.0,
  useStress: true,
  existingDebtMonthly: 0,
};

export interface Case {
  id: string;
  ruleset: RulesetId;
  input: BudgetInput;
}

export const CASES: Case[] = [
  { id: "01-legacy-excel-example", ruleset: "2024-07", input: { ...base } },
  { id: "02-current-same-profile", ruleset: "2026-08", input: { ...base } },
  {
    id: "03-current-newborn",
    ruleset: "2026-08",
    input: { ...base, children: 1, bornAfter23: true, gross: 1.2 * EOK, net: 1.0 * EOK, priceReg: 8 * EOK, priceNon: 8 * EOK },
  },
  {
    id: "04-current-bogeum-3kids",
    ruleset: "2026-08",
    input: { ...base, newlywed: false, firstTime: false, children: 3, gross: 9500 * MAN, net: 8200 * MAN, priceReg: 5.5 * EOK, priceNon: 5.5 * EOK },
  },
  {
    id: "05-current-general-high-income",
    ruleset: "2026-08",
    input: { ...base, newlywed: false, firstTime: false, gross: 1.5 * EOK, net: 1.2 * EOK, seed: 4 * EOK, netWorth: 4 * EOK, priceReg: 12 * EOK, priceNon: 12 * EOK },
  },
  {
    id: "06-current-two-houses",
    ruleset: "2026-08",
    input: { ...base, houses: 2, newlywed: false, firstTime: false, priceReg: 8 * EOK, priceNon: 8 * EOK },
  },
  {
    id: "07-current-price-tier-caps",
    ruleset: "2026-08",
    input: { ...base, newlywed: false, firstTime: false, gross: 2 * EOK, net: 1.6 * EOK, seed: 10 * EOK, netWorth: 10 * EOK, priceReg: 20 * EOK, priceNon: 30 * EOK },
  },
  {
    id: "08-current-networth-exceeds-fund-cap",
    ruleset: "2026-08",
    input: { ...base, netWorth: 6 * EOK, gross: 8000 * MAN, net: 7000 * MAN, priceReg: 5.8 * EOK, priceNon: 5.8 * EOK },
  },
  {
    id: "09-legacy-firsttime-only",
    ruleset: "2024-07",
    input: { ...base, newlywed: false, firstTime: true, gross: 6800 * MAN, net: 6000 * MAN, priceReg: 4.8 * EOK, priceNon: 4.8 * EOK },
  },
  {
    id: "10-current-didim-income-boundary",
    ruleset: "2026-08",
    input: { ...base, newlywed: false, firstTime: false, gross: 6000 * MAN, net: 5300 * MAN, priceReg: 4.5 * EOK, priceNon: 4.5 * EOK },
  },
  { id: "11-oct-same-profile", ruleset: "2026-10", input: { ...base } },
  {
    id: "12-oct-bogeum-marriage-penalty",
    ruleset: "2026-10",
    input: { ...base, firstTime: false, gross: 1.2 * EOK, grossLower: 5000 * MAN, net: 1.0 * EOK, priceReg: 5.5 * EOK, priceNon: 5.5 * EOK },
  },
  {
    id: "13-oct-local-general-credit",
    ruleset: "2026-10",
    input: { ...base, newlywed: false, firstTime: false, isMetro: false, gross: 1.5 * EOK, net: 1.2 * EOK, seed: 3 * EOK, netWorth: 3 * EOK, priceReg: 15 * EOK, priceNon: 9 * EOK },
  },
  {
    id: "14-nov-didim-marriage-penalty",
    ruleset: "2026-11",
    input: { ...base, firstTime: false, gross: 1.2 * EOK, grossLower: 5500 * MAN, net: 1.0 * EOK, priceReg: 5.5 * EOK, priceNon: 5.5 * EOK },
  },
  { id: "15-nov-same-profile", ruleset: "2026-11", input: { ...base } },
  { id: "16-jan27-under40-networth", ruleset: "2027-01", input: { ...base, under40: true, netWorth: 5.3 * EOK } },
  { id: "17-jan27-same-profile", ruleset: "2027-01", input: { ...base } },
  { id: "18-jan27-general-firsttime", ruleset: "2027-01", input: { ...base, newlywed: false, gross: 1.5 * EOK, net: 1.2 * EOK, seed: 3 * EOK, priceReg: 7 * EOK, priceNon: 7 * EOK } },
  { id: "19-jan27-solo-over30", ruleset: "2027-01", input: { ...base, newlywed: false, solo: "over30", gross: 5000 * MAN, net: 4400 * MAN, living: 100 * MAN, priceReg: 3 * EOK, priceNon: 4.5 * EOK } },
];
