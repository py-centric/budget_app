/**
 * South African Mortgage, Bond Cost & Rent-vs-Buy Calculation Engine
 * Rates anchored to SARB 2026 benchmarks & SARS 2025/2026 Transfer Duty brackets.
 */

export const SA_REPO_RATE = 7.25;
export const SA_PRIME_RATE = 10.75; // Repo 7.25% + 3.50%
export const SA_BOND_INITIATION_FEE = 6037.5; // NCA max incl. 15% VAT
export const SA_MONTHLY_SERVICE_FEE = 69; // Standard SA bank monthly bond fee
export const SA_VAT_RATE = 0.15;
export const SA_DEEDS_LODGEMENT_FEE = 52; // April 2026 Government Gazette per deed cover (VAT-exempt)
export const SA_FICA_NATURAL_EXCL_VAT = 375; // LSSA guideline per natural person (excl. VAT)
export const SA_FICA_ENTITY_EXCL_VAT = 745; // LSSA guideline for Company / CC / Trust (excl. VAT)
export const SA_DEEDS_SEARCH_EXCL_VAT = 650; // Deeds Office search & Stordoc electronic generation (excl. VAT)
export const SA_RATES_CLEARANCE_EXCL_VAT = 450; // Municipal rates clearance admin (excl. VAT)
export const SA_POSTAGE_PETTIES_EXCL_VAT = 750; // Postage, petties & courier (excl. VAT)
export const SA_LOAN_TERMS = [10, 15, 20, 25, 30] as const;
export const SA_BANKS = [
  'FNB',
  'Standard Bank',
  'Absa',
  'Nedbank',
  'Investec',
  'SA Home Loans',
] as const;

export type BuyerFicaProfile = 'individual' | 'joint' | 'entity';

export interface DeedsOfficeBand {
  label: string;
  min: number;
  max: number | null;
  fee: number;
}

export const SA_DEEDS_OFFICE_BANDS: readonly DeedsOfficeBand[] = [
  { label: 'Up to R 100 000', min: 0, max: 100000, fee: 50 },
  { label: 'R 100 001 - R 200 000', min: 100001, max: 200000, fee: 114 },
  { label: 'R 200 001 - R 300 000', min: 200001, max: 300000, fee: 727 },
  { label: 'R 300 001 - R 600 000', min: 300001, max: 600000, fee: 956 },
  { label: 'R 600 001 - R 800 000', min: 600001, max: 800000, fee: 1346 },
  { label: 'R 800 001 - R 1 000 000', min: 800001, max: 1000000, fee: 1546 },
  { label: 'R 1 000 001 - R 2 000 000', min: 1000001, max: 2000000, fee: 1738 },
  { label: 'R 2 000 001 - R 4 000 000', min: 2000001, max: 4000000, fee: 2408 },
  { label: 'R 4 000 001 - R 6 000 000', min: 4000001, max: 6000000, fee: 2922 },
  { label: 'R 6 000 001 - R 8 000 000', min: 6000001, max: 8000000, fee: 3480 },
  { label: 'R 8 000 001 - R 10 000 000', min: 8000001, max: 10000000, fee: 4068 },
  { label: 'R 10 000 001 - R 15 000 000', min: 10000001, max: 15000000, fee: 4844 },
  { label: 'R 15 000 001 - R 20 000 000', min: 15000001, max: 20000000, fee: 5818 },
  { label: 'Above R 20 000 000', min: 20000001, max: null, fee: 7751 },
] as const;

export interface LegalFeeLineItem {
  label: string;
  guidelineRef: string;
  amountExclVat: number;
  vat: number;
  amountInclVat: number;
  vatExempt?: boolean;
}

export interface LegalFeeSection {
  title: string;
  basisAmount: number;
  deedsBandLabel: string;
  deedsRegistryFee: number;
  deedsLodgementFee: number;
  conveyancingTariffExclVat: number;
  ficaFeeExclVat: number;
  disbursementsExclVat: number;
  subtotalExclVat: number;
  totalVat: number;
  totalInclVat: number;
  items: LegalFeeLineItem[];
}

export interface LegalFeeSchedule {
  profile: BuyerFicaProfile;
  transfer: LegalFeeSection;
  bond: LegalFeeSection | null;
  totalDeedsOfficeCharges: number;
  totalFicaInclVat: number;
  totalAttorneyAndDisbursementsInclVat: number;
  grandTotalLegalAndDeeds: number;
}

export interface BankOfferInput {
  bankName: string;
  ratePct: number;
}

export interface BankOfferMetrics {
  bankName: string;
  ratePct: number;
  spreadFromPrimePct: number;
  monthlyBondPayment: number;
  totalInterest: number;
  totalRepaid: number;
  requiredGrossIncome: number;
}

export interface BankOfferComparison {
  offerA: BankOfferMetrics;
  offerB: BankOfferMetrics;
  winner: 'A' | 'B' | 'tie';
  monthlySavings: number;
  fiveYearSavings: number;
  totalInterestSavings: number;
  incomeDiff: number;
}

export interface MortgageInput {
  homePrice: number; // ZAR
  downPaymentPct: number; // 0 - 60%
  interestRatePct: number; // Annual nominal rate, e.g. 10.75%
  termYears: number; // 10, 15, 20, 25, 30
  monthlyPropertyTax: number; // Municipal rates & taxes (ZAR/mo)
  monthlyLevies: number; // Sectional title / estate HOA levies (ZAR/mo)
  monthlyInsurance: number; // Homeowners comprehensive cover (HOC) (ZAR/mo)
  monthlyRent: number; // Comparable rental payment (ZAR/mo)
  extraMonthlyPayment: number; // Optional extra bond payment (ZAR/mo)
  appreciationRatePct: number; // Annual property growth rate %
  rentEscalationPct: number; // Annual rent increase %
  investmentReturnPct: number; // Annual after-tax investment return for renter opportunity cost %
  maintenanceRatePct: number; // Annual maintenance as % of home value (typically 0.5% - 1.0%)
  sellingCostPct: number; // Agent commission & exit cost % (typically 5%)
  isNewDevelopment: boolean; // If buying directly from VAT-registered developer (no transfer duty)
}

export interface UpfrontCostBreakdown {
  deposit: number;
  bondAmount: number;
  transferDuty: number;
  transferAttorneyFee: number; // incl VAT & sundries
  transferDeedsFee: number;
  bondAttorneyFee: number; // incl VAT & sundries
  bondDeedsFee: number;
  bondInitiationFee: number;
  totalTransferCosts: number;
  totalBondCosts: number;
  totalClosingCosts: number;
  totalCashRequired: number;
}

export interface MonthlyPaymentBreakdown {
  bondRepayment: number;
  extraPayment: number;
  propertyTax: number;
  levies: number;
  insurance: number;
  serviceFee: number;
  maintenanceEstimate: number;
  totalMonthlyPayment: number; // Cash out of pocket excluding maintenance
  totalMonthlyOwnershipCost: number; // Including maintenance allowance
  requiredGrossIncome: number; // SA bank 30% gross income guideline
}

export interface AmortizationMonth {
  month: number;
  year: number;
  openingBalance: number;
  payment: number;
  principalPaid: number;
  interestPaid: number;
  extraPaid: number;
  closingBalance: number;
  cumulativeInterest: number;
  cumulativePrincipal: number;
}

export interface AmortizationYear {
  year: number;
  openingBalance: number;
  totalPayment: number;
  principalPaid: number;
  interestPaid: number;
  extraPaid: number;
  closingBalance: number;
  cumulativeInterest: number;
  cumulativePrincipal: number;
}

export interface AmortizationResult {
  monthly: AmortizationMonth[];
  yearly: AmortizationYear[];
  baseMonthlyPayment: number;
  baseTotalInterest: number;
  totalInterest: number;
  totalPaid: number;
  actualMonths: number;
  interestSaved: number;
  monthsSaved: number;
}

export interface RentVsBuyYearPoint {
  year: number;
  homeValue: number;
  remainingBond: number;
  homeEquityGross: number;
  buyNetWealth: number; // Home Value - Bond Balance - Selling Costs
  buyCumulativeCashOut: number; // Deposit + Closing Costs + Monthly ownership outlays
  rentPortfolioValue: number; // Invested Deposit + Closing Costs + Monthly cash flow difference
  rentCumulativeCashOut: number; // Total rent paid over time
  netAdvantageBuy: number; // buyNetWealth - rentPortfolioValue
  annualRentMonthly: number; // Monthly rent in that year
}

export interface RentVsBuySummary {
  points: RentVsBuyYearPoint[];
  horizonYears: number;
  breakEvenYear: number | null;
  tenYearBuyWealth: number;
  tenYearRentWealth: number;
  tenYearAdvantageBuy: number;
  finalBuyWealth: number;
  finalRentWealth: number;
  finalAdvantageBuy: number;
  totalRentPaid: number;
  totalInterestPaid: number;
}

export interface LoanTermComparisonRow {
  termYears: number;
  monthlyBondPayment: number;
  totalMonthlyHousing: number;
  totalInterest: number;
  totalRepaid: number;
  requiredGrossIncome: number;
  interestDeltaVs20: number;
  monthlyDeltaVs20: number;
}

export interface SavedScenario {
  id: string;
  name: string;
  savedAt: string;
  input: MortgageInput;
}

export interface PresetConfig {
  id: string;
  name: string;
  subtitle: string;
  input: MortgageInput;
}

export const DEFAULT_INPUT: MortgageInput = {
  homePrice: 2400000,
  downPaymentPct: 10,
  interestRatePct: SA_PRIME_RATE,
  termYears: 20,
  monthlyPropertyTax: 2400,
  monthlyLevies: 1200,
  monthlyInsurance: 950,
  monthlyRent: 18500,
  extraMonthlyPayment: 0,
  appreciationRatePct: 4.5,
  rentEscalationPct: 6.0,
  investmentReturnPct: 8.5,
  maintenanceRatePct: 0.6,
  sellingCostPct: 5.0,
  isNewDevelopment: false,
};

export const SA_PRESETS: PresetConfig[] = [
  {
    id: 'starter-flat',
    name: 'Starter Apartment',
    subtitle: 'Transfer duty exempt · 100% bond',
    input: {
      ...DEFAULT_INPUT,
      homePrice: 1150000,
      downPaymentPct: 0,
      interestRatePct: 10.75,
      termYears: 20,
      monthlyPropertyTax: 950,
      monthlyLevies: 1850,
      monthlyInsurance: 450,
      monthlyRent: 10500,
      extraMonthlyPayment: 0,
    },
  },
  {
    id: 'family-home',
    name: 'Family Suburban Home',
    subtitle: 'Prime rate · 10% deposit',
    input: { ...DEFAULT_INPUT },
  },
  {
    id: 'estate-residence',
    name: 'Estate Residence',
    subtitle: 'Prime − 0.50% · 15% deposit',
    input: {
      ...DEFAULT_INPUT,
      homePrice: 4200000,
      downPaymentPct: 15,
      interestRatePct: 10.25,
      termYears: 20,
      monthlyPropertyTax: 3900,
      monthlyLevies: 2800,
      monthlyInsurance: 1650,
      monthlyRent: 31000,
      extraMonthlyPayment: 2000,
    },
  },
];

/**
 * SARS 2025 / 2026 Transfer Duty Brackets (natural persons & entities).
 */
export function calculateTransferDuty(propertyPrice: number): number {
  const price = Math.max(0, propertyPrice);
  if (price <= 1210000) return 0;
  if (price <= 1663800) return (price - 1210000) * 0.03;
  if (price <= 2329300) return 13614 + (price - 1663800) * 0.06;
  if (price <= 2994800) return 53544 + (price - 2329300) * 0.08;
  if (price <= 13310000) return 106784 + (price - 2994800) * 0.11;
  return 1241456 + (price - 13310000) * 0.13;
}

/**
 * South African Deeds Office registration fee band lookup (April 2026 Government Gazette).
 */
export function getDeedsOfficeBand(amount: number): DeedsOfficeBand | null {
  const val = Math.max(0, amount);
  if (val === 0) return null;
  for (const band of SA_DEEDS_OFFICE_BANDS) {
    if (band.max === null || val <= band.max) {
      return band;
    }
  }
  return SA_DEEDS_OFFICE_BANDS[SA_DEEDS_OFFICE_BANDS.length - 1];
}

/**
 * South African Deeds Office registration + mandatory lodgement fee (April 2026 Gazette, VAT-exempt).
 */
export function calculateDeedsOfficeFee(amount: number): number {
  const band = getDeedsOfficeBand(amount);
  if (!band) return 0;
  return band.fee + SA_DEEDS_LODGEMENT_FEE;
}

/**
 * LSSA July 2026 Conveyancing Guideline tariff (excl. 15% VAT).
 */
export function calculateLssaConveyancingTariffExclVat(amount: number): number {
  const val = Math.max(0, amount);
  if (val === 0) return 0;

  if (val <= 100000) {
    return 6875;
  }
  if (val <= 500000) {
    return 6875 + Math.ceil((val - 100000) / 50000) * 1100;
  }
  if (val <= 1000000) {
    return 15675 + Math.ceil((val - 500000) / 100000) * 2120;
  }
  if (val <= 5000000) {
    return 26275 + Math.ceil((val - 1000000) / 200000) * 2120;
  }
  return 68675 + Math.ceil((val - 5000000) / 1000000) * 5340;
}

export function getFicaFeeExclVat(profile: BuyerFicaProfile): number {
  if (profile === 'joint') return SA_FICA_NATURAL_EXCL_VAT * 2;
  if (profile === 'entity') return SA_FICA_ENTITY_EXCL_VAT;
  return SA_FICA_NATURAL_EXCL_VAT;
}

function buildLegalSection(
  title: string,
  basisAmount: number,
  profile: BuyerFicaProfile,
  includeRatesClearance: boolean
): LegalFeeSection {
  const safeAmount = Math.max(0, basisAmount);
  const band = getDeedsOfficeBand(safeAmount);
  const deedsRegistryFee = band ? band.fee : 0;
  const deedsLodgementFee = safeAmount > 0 ? SA_DEEDS_LODGEMENT_FEE : 0;
  const conveyancingTariffExclVat = calculateLssaConveyancingTariffExclVat(safeAmount);
  const ficaFeeExclVat = safeAmount > 0 ? getFicaFeeExclVat(profile) : 0;
  const deedsSearchExclVat = safeAmount > 0 ? SA_DEEDS_SEARCH_EXCL_VAT : 0;
  const ratesClearanceExclVat =
    safeAmount > 0 && includeRatesClearance ? SA_RATES_CLEARANCE_EXCL_VAT : 0;
  const postageExclVat = safeAmount > 0 ? SA_POSTAGE_PETTIES_EXCL_VAT : 0;

  const makeTaxable = (
    label: string,
    guidelineRef: string,
    amountExclVat: number
  ): LegalFeeLineItem => {
    const vat = Math.round(amountExclVat * SA_VAT_RATE * 100) / 100;
    return {
      label,
      guidelineRef,
      amountExclVat,
      vat,
      amountInclVat: Math.round((amountExclVat + vat) * 100) / 100,
    };
  };

  const makeExempt = (
    label: string,
    guidelineRef: string,
    amount: number
  ): LegalFeeLineItem => ({
    label,
    guidelineRef,
    amountExclVat: amount,
    vat: 0,
    amountInclVat: amount,
    vatExempt: true,
  });

  const ficaDesc =
    profile === 'joint'
      ? 'FICA Act screening & KYC (2 natural persons)'
      : profile === 'entity'
        ? 'FICA Act UBO, CIPC & trust/director screening'
        : 'FICA Act identity, address & bureau screening';

  const items: LegalFeeLineItem[] = [
    makeTaxable('Conveyancing Attorney Tariff', 'LSSA 2026 recommended sliding scale', conveyancingTariffExclVat),
    makeTaxable('FICA Verification & Compliance', ficaDesc, ficaFeeExclVat),
    makeTaxable('Deeds Office Search & Stordoc', 'LexisConvey / electronic deed generation', deedsSearchExclVat),
    ...(includeRatesClearance
      ? [
          makeTaxable(
            'Rates Clearance Admin Fee',
            'Municipal clearance certificate lodgement',
            ratesClearanceExclVat
          ),
        ]
      : []),
    makeTaxable('Postage, Petties & Courier', 'Standard conveyancing office disbursement', postageExclVat),
    makeExempt(
      'Deeds Office Registration Fee',
      band ? `Apr 2026 Gazette (${band.label})` : 'Statutory fee (VAT-exempt)',
      deedsRegistryFee
    ),
    makeExempt(
      'Deeds Office Lodgement Cover',
      'Mandatory Apr 2026 statutory lodgement fee',
      deedsLodgementFee
    ),
  ];

  const disbursementsExclVat = deedsSearchExclVat + ratesClearanceExclVat + postageExclVat;
  const taxableSubtotal = conveyancingTariffExclVat + ficaFeeExclVat + disbursementsExclVat;
  const totalVat = Math.round(taxableSubtotal * SA_VAT_RATE);
  const subtotalExclVat = taxableSubtotal + deedsRegistryFee + deedsLodgementFee;
  const totalInclVat = Math.round(taxableSubtotal + totalVat + deedsRegistryFee + deedsLodgementFee);

  return {
    title,
    basisAmount: safeAmount,
    deedsBandLabel: band ? band.label : 'None',
    deedsRegistryFee,
    deedsLodgementFee,
    conveyancingTariffExclVat,
    ficaFeeExclVat,
    disbursementsExclVat,
    subtotalExclVat,
    totalVat,
    totalInclVat,
    items,
  };
}

/**
 * Full itemized South African Deeds Office, Conveyancing & FICA legal fee schedule.
 */
export function calculateLegalFeeSchedule(
  homePrice: number,
  bondAmount: number,
  profile: BuyerFicaProfile = 'individual'
): LegalFeeSchedule {
  const transfer = buildLegalSection('Property Transfer Registration', homePrice, profile, true);
  const bond =
    bondAmount > 0 ? buildLegalSection('Mortgage Bond Registration', bondAmount, profile, false) : null;

  const totalDeedsOfficeCharges =
    transfer.deedsRegistryFee +
    transfer.deedsLodgementFee +
    (bond ? bond.deedsRegistryFee + bond.deedsLodgementFee : 0);

  const totalFicaExclVat = transfer.ficaFeeExclVat + (bond ? bond.ficaFeeExclVat : 0);
  const totalFicaInclVat = Math.round(totalFicaExclVat * (1 + SA_VAT_RATE));

  const transferAttorneyInclVat =
    transfer.totalInclVat - transfer.deedsRegistryFee - transfer.deedsLodgementFee;
  const bondAttorneyInclVat = bond
    ? bond.totalInclVat - bond.deedsRegistryFee - bond.deedsLodgementFee
    : 0;

  return {
    profile,
    transfer,
    bond,
    totalDeedsOfficeCharges,
    totalFicaInclVat,
    totalAttorneyAndDisbursementsInclVat: transferAttorneyInclVat + bondAttorneyInclVat,
    grandTotalLegalAndDeeds: transfer.totalInclVat + (bond ? bond.totalInclVat : 0),
  };
}

/**
 * Estimated SA Conveyancing / Bond Registration attorney tariff incl. FICA, disbursements & 15% VAT.
 */
export function calculateConveyancingFee(amount: number, includeRatesClearance = false): number {
  const safe = Math.max(0, amount);
  if (safe === 0) return 0;
  const section = buildLegalSection('Registration', safe, 'individual', includeRatesClearance);
  return section.totalInclVat - section.deedsRegistryFee - section.deedsLodgementFee;
}

export function calculateUpfrontCosts(
  homePrice: number,
  downPaymentPct: number,
  isNewDevelopment = false
): UpfrontCostBreakdown {
  const safePrice = Math.max(0, homePrice);
  const clampedDepositPct = Math.min(100, Math.max(0, downPaymentPct));
  const deposit = Math.round((safePrice * clampedDepositPct) / 100);
  const bondAmount = Math.max(0, safePrice - deposit);

  const legal = calculateLegalFeeSchedule(safePrice, bondAmount, 'individual');
  const transferDuty = isNewDevelopment ? 0 : Math.round(calculateTransferDuty(safePrice));
  const transferDeedsFee = legal.transfer.deedsRegistryFee + legal.transfer.deedsLodgementFee;
  const transferAttorneyFee = legal.transfer.totalInclVat - transferDeedsFee;

  const bondDeedsFee = legal.bond
    ? legal.bond.deedsRegistryFee + legal.bond.deedsLodgementFee
    : 0;
  const bondAttorneyFee = legal.bond ? legal.bond.totalInclVat - bondDeedsFee : 0;
  const bondInitiationFee = bondAmount > 0 ? SA_BOND_INITIATION_FEE : 0;

  const totalTransferCosts = transferDuty + transferAttorneyFee + transferDeedsFee;
  const totalBondCosts = bondAttorneyFee + bondDeedsFee + bondInitiationFee;
  const totalClosingCosts = totalTransferCosts + totalBondCosts;

  return {
    deposit,
    bondAmount,
    transferDuty,
    transferAttorneyFee,
    transferDeedsFee,
    bondAttorneyFee,
    bondDeedsFee,
    bondInitiationFee,
    totalTransferCosts,
    totalBondCosts,
    totalClosingCosts,
    totalCashRequired: deposit + totalClosingCosts,
  };
}

/**
 * Side-by-side comparison of two South African bank bond rate offers.
 */
export function compareBankOffers(
  bondAmount: number,
  termYears: number,
  offerA: BankOfferInput,
  offerB: BankOfferInput
): BankOfferComparison {
  const safeBond = Math.max(0, bondAmount);
  const totalMonths = Math.max(1, Math.round(termYears * 12));

  const buildMetrics = (offer: BankOfferInput): BankOfferMetrics => {
    const ratePct = Math.max(0, Number(offer.ratePct.toFixed(2)));
    const monthlyBondPayment = calculateMonthlyBondPayment(safeBond, ratePct, termYears);
    const totalRepaid = safeBond > 0 ? monthlyBondPayment * totalMonths : 0;
    const totalInterest = Math.max(0, totalRepaid - safeBond);
    const requiredGrossIncome = monthlyBondPayment > 0 ? monthlyBondPayment / 0.3 : 0;

    return {
      bankName: offer.bankName,
      ratePct,
      spreadFromPrimePct: Number((ratePct - SA_PRIME_RATE).toFixed(2)),
      monthlyBondPayment,
      totalInterest,
      totalRepaid,
      requiredGrossIncome,
    };
  };

  const metricsA = buildMetrics(offerA);
  const metricsB = buildMetrics(offerB);
  const diffMonthly = metricsB.monthlyBondPayment - metricsA.monthlyBondPayment;

  let winner: 'A' | 'B' | 'tie' = 'tie';
  if (Math.abs(diffMonthly) >= 0.5) {
    winner = diffMonthly > 0 ? 'A' : 'B';
  }

  const monthlySavings = Math.abs(diffMonthly);
  const totalInterestSavings = Math.abs(metricsB.totalInterest - metricsA.totalInterest);

  return {
    offerA: metricsA,
    offerB: metricsB,
    winner,
    monthlySavings,
    fiveYearSavings: monthlySavings * 60,
    totalInterestSavings,
    incomeDiff: Math.abs(metricsB.requiredGrossIncome - metricsA.requiredGrossIncome),
  };
}

export function calculateMonthlyBondPayment(
  principal: number,
  annualRatePct: number,
  termYears: number
): number {
  const p = Math.max(0, principal);
  const n = Math.max(1, Math.round(termYears * 12));
  if (p === 0) return 0;

  const r = Math.max(0, annualRatePct) / 100 / 12;
  if (r === 0) return p / n;

  const factor = Math.pow(1 + r, n);
  return (p * (r * factor)) / (factor - 1);
}

export function calculateMonthlyBreakdown(input: MortgageInput): MonthlyPaymentBreakdown {
  const upfront = calculateUpfrontCosts(input.homePrice, input.downPaymentPct, input.isNewDevelopment);
  const bondRepayment = calculateMonthlyBondPayment(
    upfront.bondAmount,
    input.interestRatePct,
    input.termYears
  );
  const extraPayment = upfront.bondAmount > 0 ? Math.max(0, input.extraMonthlyPayment) : 0;
  const serviceFee = upfront.bondAmount > 0 ? SA_MONTHLY_SERVICE_FEE : 0;
  const maintenanceEstimate = (Math.max(0, input.homePrice) * (input.maintenanceRatePct / 100)) / 12;

  const totalMonthlyPayment =
    bondRepayment +
    extraPayment +
    input.monthlyPropertyTax +
    input.monthlyLevies +
    input.monthlyInsurance +
    serviceFee;

  const totalMonthlyOwnershipCost = totalMonthlyPayment + maintenanceEstimate;
  const requiredGrossIncome = bondRepayment > 0 ? bondRepayment / 0.3 : 0;

  return {
    bondRepayment,
    extraPayment,
    propertyTax: input.monthlyPropertyTax,
    levies: input.monthlyLevies,
    insurance: input.monthlyInsurance,
    serviceFee,
    maintenanceEstimate,
    totalMonthlyPayment,
    totalMonthlyOwnershipCost,
    requiredGrossIncome,
  };
}

export function generateAmortizationSchedule(
  principal: number,
  annualRatePct: number,
  termYears: number,
  extraMonthlyPayment = 0
): AmortizationResult {
  const safePrincipal = Math.max(0, principal);
  const totalMonths = Math.max(1, Math.round(termYears * 12));
  const monthlyRate = Math.max(0, annualRatePct) / 100 / 12;
  const baseMonthlyPayment = calculateMonthlyBondPayment(safePrincipal, annualRatePct, termYears);
  const baseTotalInterest =
    safePrincipal > 0 ? Math.max(0, baseMonthlyPayment * totalMonths - safePrincipal) : 0;

  if (safePrincipal === 0) {
    return {
      monthly: [],
      yearly: [],
      baseMonthlyPayment: 0,
      baseTotalInterest: 0,
      totalInterest: 0,
      totalPaid: 0,
      actualMonths: 0,
      interestSaved: 0,
      monthsSaved: 0,
    };
  }

  const extra = Math.max(0, extraMonthlyPayment);
  const monthly: AmortizationMonth[] = [];
  let balance = safePrincipal;
  let cumulativeInterest = 0;
  let cumulativePrincipal = 0;

  for (let m = 1; m <= totalMonths && balance > 0.005; m++) {
    const openingBalance = balance;
    const interestPaid = openingBalance * monthlyRate;
    const scheduledPrincipal = Math.max(0, baseMonthlyPayment - interestPaid);
    const totalPrincipalAttempt = scheduledPrincipal + extra;
    const principalPaidTotal = Math.min(openingBalance, totalPrincipalAttempt);
    const extraPaid = Math.max(0, principalPaidTotal - scheduledPrincipal);
    const principalPaid = Math.max(0, principalPaidTotal - extraPaid);
    const payment = interestPaid + principalPaidTotal;

    balance = Math.max(0, openingBalance - principalPaidTotal);
    cumulativeInterest += interestPaid;
    cumulativePrincipal += principalPaidTotal;

    monthly.push({
      month: m,
      year: Math.ceil(m / 12),
      openingBalance,
      payment,
      principalPaid,
      interestPaid,
      extraPaid,
      closingBalance: balance,
      cumulativeInterest,
      cumulativePrincipal,
    });
  }

  // Group into yearly summaries
  const yearlyMap = new Map<number, AmortizationYear>();
  for (const row of monthly) {
    const existing = yearlyMap.get(row.year);
    if (!existing) {
      yearlyMap.set(row.year, {
        year: row.year,
        openingBalance: row.openingBalance,
        totalPayment: row.payment,
        principalPaid: row.principalPaid,
        interestPaid: row.interestPaid,
        extraPaid: row.extraPaid,
        closingBalance: row.closingBalance,
        cumulativeInterest: row.cumulativeInterest,
        cumulativePrincipal: row.cumulativePrincipal,
      });
    } else {
      existing.totalPayment += row.payment;
      existing.principalPaid += row.principalPaid;
      existing.interestPaid += row.interestPaid;
      existing.extraPaid += row.extraPaid;
      existing.closingBalance = row.closingBalance;
      existing.cumulativeInterest = row.cumulativeInterest;
      existing.cumulativePrincipal = row.cumulativePrincipal;
    }
  }

  const yearly = Array.from(yearlyMap.values());
  const actualMonths = monthly.length;
  const totalInterest = cumulativeInterest;
  const totalPaid = cumulativePrincipal + cumulativeInterest;

  return {
    monthly,
    yearly,
    baseMonthlyPayment,
    baseTotalInterest,
    totalInterest,
    totalPaid,
    actualMonths,
    interestSaved: Math.max(0, baseTotalInterest - totalInterest),
    monthsSaved: Math.max(0, totalMonths - actualMonths),
  };
}

export function calculateRentVsBuyProjection(input: MortgageInput): RentVsBuySummary {
  const upfront = calculateUpfrontCosts(input.homePrice, input.downPaymentPct, input.isNewDevelopment);
  const horizonYears = Math.max(10, input.termYears);
  const amort = generateAmortizationSchedule(
    upfront.bondAmount,
    input.interestRatePct,
    input.termYears,
    input.extraMonthlyPayment
  );

  const monthlyAppreciation = Math.pow(1 + input.appreciationRatePct / 100, 1 / 12) - 1;
  const monthlyInvestReturn = Math.pow(1 + input.investmentReturnPct / 100, 1 / 12) - 1;
  const sellingCostFraction = Math.max(0, input.sellingCostPct) / 100;
  const maintenanceMonthlyFraction = Math.max(0, input.maintenanceRatePct) / 100 / 12;
  const runningEscalationAnnual = 0.05; // Municipal rates, levies & insurance inflate at ~5% p.a.

  let homeValue = input.homePrice;
  let rentPortfolio = upfront.totalCashRequired; // Renter invests deposit + upfront transfer/bond fees
  let buyCumulativeCashOut = upfront.totalCashRequired;
  let rentCumulativeCashOut = 0;

  const points: RentVsBuyYearPoint[] = [
    {
      year: 0,
      homeValue: input.homePrice,
      remainingBond: upfront.bondAmount,
      homeEquityGross: upfront.deposit,
      buyNetWealth: upfront.deposit - input.homePrice * sellingCostFraction,
      buyCumulativeCashOut: upfront.totalCashRequired,
      rentPortfolioValue: upfront.totalCashRequired,
      rentCumulativeCashOut: 0,
      netAdvantageBuy:
        upfront.deposit - input.homePrice * sellingCostFraction - upfront.totalCashRequired,
      annualRentMonthly: input.monthlyRent,
    },
  ];

  let breakEvenYear: number | null = null;
  const totalMonths = horizonYears * 12;

  for (let m = 1; m <= totalMonths; m++) {
    const yearIndex = Math.floor((m - 1) / 12); // 0-indexed year
    const amortMonth = amort.monthly[m - 1];
    const bondOutflow = amortMonth ? amortMonth.payment : 0;
    const serviceFee = amortMonth ? SA_MONTHLY_SERVICE_FEE : 0;
    const remainingBond = amortMonth ? amortMonth.closingBalance : 0;

    homeValue = homeValue * (1 + monthlyAppreciation);

    const escalationFactor = Math.pow(1 + runningEscalationAnnual, yearIndex);
    const monthlyRates = input.monthlyPropertyTax * escalationFactor;
    const monthlyLevy = input.monthlyLevies * escalationFactor;
    const monthlyIns = input.monthlyInsurance * escalationFactor;
    const monthlyMaint = homeValue * maintenanceMonthlyFraction;

    const totalBuyMonthlyOutflow = bondOutflow + serviceFee + monthlyRates + monthlyLevy + monthlyIns + monthlyMaint;
    const currentMonthlyRent = input.monthlyRent * Math.pow(1 + input.rentEscalationPct / 100, yearIndex);

    buyCumulativeCashOut += totalBuyMonthlyOutflow;
    rentCumulativeCashOut += currentMonthlyRent;

    // Renter compounds investment portfolio and adds/withdraws the monthly cash flow delta
    const monthlyDiffForRenter = totalBuyMonthlyOutflow - currentMonthlyRent;
    rentPortfolio = rentPortfolio * (1 + monthlyInvestReturn) + monthlyDiffForRenter;

    if (m % 12 === 0) {
      const year = m / 12;
      const homeEquityGross = homeValue - remainingBond;
      const buyNetWealth = homeValue - remainingBond - homeValue * sellingCostFraction;
      const netAdvantageBuy = buyNetWealth - rentPortfolio;

      if (breakEvenYear === null && netAdvantageBuy >= 0) {
        breakEvenYear = year;
      }

      points.push({
        year,
        homeValue,
        remainingBond,
        homeEquityGross,
        buyNetWealth,
        buyCumulativeCashOut,
        rentPortfolioValue: rentPortfolio,
        rentCumulativeCashOut,
        netAdvantageBuy,
        annualRentMonthly: currentMonthlyRent,
      });
    }
  }

  const tenYearPoint = points.find((p) => p.year === 10) ?? points[points.length - 1];
  const finalPoint = points[points.length - 1];

  return {
    points,
    horizonYears,
    breakEvenYear,
    tenYearBuyWealth: tenYearPoint.buyNetWealth,
    tenYearRentWealth: tenYearPoint.rentPortfolioValue,
    tenYearAdvantageBuy: tenYearPoint.netAdvantageBuy,
    finalBuyWealth: finalPoint.buyNetWealth,
    finalRentWealth: finalPoint.rentPortfolioValue,
    finalAdvantageBuy: finalPoint.netAdvantageBuy,
    totalRentPaid: finalPoint.rentCumulativeCashOut,
    totalInterestPaid: amort.totalInterest,
  };
}

export function calculateTermComparison(input: MortgageInput): LoanTermComparisonRow[] {
  const upfront = calculateUpfrontCosts(input.homePrice, input.downPaymentPct, input.isNewDevelopment);
  const maintenance = (input.homePrice * (input.maintenanceRatePct / 100)) / 12;

  const base20Payment = calculateMonthlyBondPayment(upfront.bondAmount, input.interestRatePct, 20);
  const base20TotalInterest =
    upfront.bondAmount > 0 ? Math.max(0, base20Payment * 240 - upfront.bondAmount) : 0;

  return SA_LOAN_TERMS.map((termYears) => {
    const monthlyBondPayment = calculateMonthlyBondPayment(
      upfront.bondAmount,
      input.interestRatePct,
      termYears
    );
    const totalRepaid = upfront.bondAmount > 0 ? monthlyBondPayment * termYears * 12 : 0;
    const totalInterest = Math.max(0, totalRepaid - upfront.bondAmount);
    const serviceFee = upfront.bondAmount > 0 ? SA_MONTHLY_SERVICE_FEE : 0;
    const totalMonthlyHousing =
      monthlyBondPayment +
      input.monthlyPropertyTax +
      input.monthlyLevies +
      input.monthlyInsurance +
      serviceFee +
      maintenance;

    return {
      termYears,
      monthlyBondPayment,
      totalMonthlyHousing,
      totalInterest,
      totalRepaid,
      requiredGrossIncome: monthlyBondPayment > 0 ? monthlyBondPayment / 0.3 : 0,
      interestDeltaVs20: totalInterest - base20TotalInterest,
      monthlyDeltaVs20: monthlyBondPayment - base20Payment,
    };
  });
}

export interface RateSensitivityRow {
  deltaPct: number; // -1, -0.5, 0, 0.5, 1
  ratePct: number;
  monthlyBondPayment: number;
  monthlyDelta: number;
  totalInterest: number;
  interestDelta: number;
}

export interface ExtraPaymentSimulation {
  extraMonthlyPayment: number;
  baseMonthlyPayment: number;
  newMonthlyOutlay: number;
  baseMonths: number;
  newMonths: number;
  monthsSaved: number;
  baseTotalInterest: number;
  newTotalInterest: number;
  interestSaved: number;
  interestSavedPct: number;
}

export const RATE_SENSITIVITY_SHOCKS = [-1.0, -0.5, 0, 0.5, 1.0] as const;

export function calculateRateSensitivity(
  bondAmount: number,
  baseRatePct: number,
  termYears: number,
  shocks: readonly number[] = RATE_SENSITIVITY_SHOCKS
): RateSensitivityRow[] {
  const safeBond = Math.max(0, bondAmount);
  const totalMonths = Math.max(1, Math.round(termYears * 12));
  const baseMonthly = calculateMonthlyBondPayment(safeBond, baseRatePct, termYears);
  const baseInterest = safeBond > 0 ? Math.max(0, baseMonthly * totalMonths - safeBond) : 0;

  return shocks.map((deltaPct) => {
    const ratePct = Math.max(0, Number((baseRatePct + deltaPct).toFixed(2)));
    const monthlyBondPayment = calculateMonthlyBondPayment(safeBond, ratePct, termYears);
    const totalInterest = safeBond > 0 ? Math.max(0, monthlyBondPayment * totalMonths - safeBond) : 0;

    return {
      deltaPct,
      ratePct,
      monthlyBondPayment,
      monthlyDelta: monthlyBondPayment - baseMonthly,
      totalInterest,
      interestDelta: totalInterest - baseInterest,
    };
  });
}

export function simulateExtraPaymentImpact(
  bondAmount: number,
  annualRatePct: number,
  termYears: number,
  extraMonthlyPayment: number
): ExtraPaymentSimulation {
  const baseMonths = Math.max(1, Math.round(termYears * 12));
  const result = generateAmortizationSchedule(
    bondAmount,
    annualRatePct,
    termYears,
    Math.max(0, extraMonthlyPayment)
  );
  const interestSavedPct =
    result.baseTotalInterest > 0 ? (result.interestSaved / result.baseTotalInterest) * 100 : 0;

  return {
    extraMonthlyPayment: Math.max(0, extraMonthlyPayment),
    baseMonthlyPayment: result.baseMonthlyPayment,
    newMonthlyOutlay: result.baseMonthlyPayment + (bondAmount > 0 ? Math.max(0, extraMonthlyPayment) : 0),
    baseMonths: bondAmount > 0 ? baseMonths : 0,
    newMonths: result.actualMonths,
    monthsSaved: result.monthsSaved,
    baseTotalInterest: result.baseTotalInterest,
    newTotalInterest: result.totalInterest,
    interestSaved: result.interestSaved,
    interestSavedPct,
  };
}

export const QUICK_DEPOSIT_PERCENTAGES = [0, 10, 20, 30] as const;

export interface DepositOptionSummary {
  depositPct: number;
  depositAmount: number;
  bondAmount: number;
  monthlyBondPayment: number;
  totalInterest: number;
  interestSavedVsZero: number;
}

export function simulateDepositOptions(
  homePrice: number,
  annualRatePct: number,
  termYears: number,
  percentages: readonly number[] = QUICK_DEPOSIT_PERCENTAGES
): DepositOptionSummary[] {
  const safePrice = Math.max(0, homePrice);
  const totalMonths = Math.max(1, Math.round(termYears * 12));
  const zeroMonthly = calculateMonthlyBondPayment(safePrice, annualRatePct, termYears);
  const zeroInterest = safePrice > 0 ? Math.max(0, zeroMonthly * totalMonths - safePrice) : 0;

  return percentages.map((depositPct) => {
    const clampedPct = Math.min(100, Math.max(0, depositPct));
    const depositAmount = Math.round((safePrice * clampedPct) / 100);
    const bondAmount = Math.max(0, safePrice - depositAmount);
    const monthlyBondPayment = calculateMonthlyBondPayment(bondAmount, annualRatePct, termYears);
    const totalInterest = bondAmount > 0 ? Math.max(0, monthlyBondPayment * totalMonths - bondAmount) : 0;

    return {
      depositPct: clampedPct,
      depositAmount,
      bondAmount,
      monthlyBondPayment,
      totalInterest,
      interestSavedVsZero: Math.max(0, zeroInterest - totalInterest),
    };
  });
}

export function formatZAR(value: number, decimals = 0): string {
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat('en-ZA', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  const clean = formatted.replace(/\u00a0/g, ' ').replace(/,/g, ' ');
  return value < 0 ? `-R ${clean}` : `R ${clean}`;
}

export function formatCompactZAR(value: number): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `${sign}R ${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}R ${Math.round(abs / 1_000)}k`;
  }
  return `${sign}R ${Math.round(abs)}`;
}
