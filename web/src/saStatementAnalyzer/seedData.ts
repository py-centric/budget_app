// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
import {classifyTransaction} from './categorizer.ts';
import {inferInitialSeedTags} from './transactionTags.ts';
import type {BankAccount, Transaction, VirtualCard} from './types.ts';

export const SEED_ACCOUNTS: BankAccount[] = [
  // Standard Bank  -  3 accounts under the SAME bank (2 Personal + 1 Business)
  {
    id: 'acc-sbsa-prestige',
    bank: 'Standard Bank',
    accountName: 'Standard Bank Prestige Current',
    accountNumberMasked: '•••• 4821',
    accountType: 'Prestige Current',
    ownership: 'personal',
    currency: 'ZAR',
    currentBalanceCents: 4682045n,
    creditRatePct: 1.25,
    overdraftRatePct: 18.75,
  },
  {
    id: 'acc-sbsa-puresave',
    bank: 'Standard Bank',
    accountName: 'Standard Bank PureSave Money Market',
    accountNumberMasked: '•••• 6305',
    accountType: 'Money Market',
    ownership: 'personal',
    currency: 'ZAR',
    currentBalanceCents: 9540000n,
    creditRatePct: 7.25,
  },
  {
    id: 'acc-sbsa-business',
    bank: 'Standard Bank',
    accountName: 'Standard Bank Business Current',
    accountNumberMasked: '•••• 7710',
    accountType: 'Business Current',
    ownership: 'business',
    businessName: 'Highveld Studio (Pty) Ltd',
    registrationOrVatNumber: 'VAT 4520198831',
    currency: 'ZAR',
    currentBalanceCents: 14865000n,
    creditRatePct: 0.85,
    overdraftRatePct: 16.5,
  },

  // Investec  -  2 accounts under the SAME bank (1 Personal + 1 Business Treasury)
  {
    id: 'acc-investec-pb',
    bank: 'Investec',
    accountName: 'Investec Private Bank Account',
    accountNumberMasked: '•••• 9104',
    accountType: 'Private Bank Account',
    ownership: 'personal',
    currency: 'ZAR',
    currentBalanceCents: 18435080n,
    creditRatePct: 5.85,
    overdraftRatePct: 15.25,
  },
  {
    id: 'acc-investec-biz-mm',
    bank: 'Investec',
    accountName: 'Investec Corporate Cash Manager',
    accountNumberMasked: '•••• 9188',
    accountType: 'Commercial Money Market',
    ownership: 'business',
    businessName: 'Highveld Studio (Pty) Ltd',
    registrationOrVatNumber: 'VAT 4520198831',
    currency: 'ZAR',
    currentBalanceCents: 21500000n,
    creditRatePct: 8.1,
  },

  // RMB  -  Personal Private Suite
  {
    id: 'acc-rmb-suite',
    bank: 'RMB',
    accountName: 'RMB Private Bank Suite',
    accountNumberMasked: '•••• 3379',
    accountType: 'Private Suite',
    ownership: 'personal',
    currency: 'ZAR',
    currentBalanceCents: 6219015n,
    creditRatePct: 2.1,
    overdraftRatePct: 17.5,
  },
];

export const SEED_VIRTUAL_CARDS: VirtualCard[] = [
  // Multiple cards under Standard Bank (across Personal & Business accounts)
  {
    id: 'card-sbsa-prestige-physical',
    accountId: 'acc-sbsa-prestige',
    bank: 'Standard Bank',
    label: 'Prestige World Citizen Mastercard',
    last4: '4829',
    kind: 'physical',
    status: 'active',
    monthlySpendLimitCents: 2500000n,
    cardHolder: 'Primary Personal',
    lockedMerchantHint: 'POS Retail, Fuel & Groceries',
    colorAccent: 'slate',
  },
  {
    id: 'vc-sbsa-shyft-prepaid',
    accountId: 'acc-sbsa-prestige',
    bank: 'Standard Bank',
    label: 'Shyft Prepaid Virtual Card',
    last4: '8841',
    kind: 'prepaid',
    status: 'active',
    monthlySpendLimitCents: 350000n,
    prepaidBalanceCents: 142000n,
    autoReloadThresholdCents: 60000n,
    cardHolder: 'Primary Personal',
    lockedMerchantHint: 'Streaming & Takealot E-Commerce',
    colorAccent: 'blue',
  },
  {
    id: 'card-sbsa-biz-director',
    accountId: 'acc-sbsa-business',
    bank: 'Standard Bank',
    label: 'Highveld Director Business Mastercard',
    last4: '7712',
    kind: 'business-card',
    status: 'active',
    monthlySpendLimitCents: 3500000n,
    cardHolder: 'Managing Director',
    lockedMerchantHint: 'Client Travel, Hardware & Operations',
    colorAccent: 'emerald',
  },
  {
    id: 'vc-sbsa-biz-cloud-prepaid',
    accountId: 'acc-sbsa-business',
    bank: 'Standard Bank',
    label: 'Highveld Cloud & SaaS Prepaid Virtual',
    last4: '7749',
    kind: 'prepaid',
    status: 'active',
    monthlySpendLimitCents: 600000n,
    prepaidBalanceCents: 235000n,
    autoReloadThresholdCents: 90000n,
    cardHolder: 'DevOps & Finance',
    lockedMerchantHint: 'Xero, Microsoft 365 & Cloud Infrastructure',
    colorAccent: 'emerald',
  },

  // Multiple cards under Investec
  {
    id: 'card-investec-visa-physical',
    accountId: 'acc-investec-pb',
    bank: 'Investec',
    label: 'Investec Private Visa Infinite',
    last4: '9108',
    kind: 'physical',
    status: 'active',
    monthlySpendLimitCents: 4000000n,
    cardHolder: 'Primary Personal',
    lockedMerchantHint: 'Domestic Travel & Woolworths',
    colorAccent: 'slate',
  },
  {
    id: 'vc-investec-saas-linked',
    accountId: 'acc-investec-pb',
    bank: 'Investec',
    label: 'Investec Digital Media & Cloud Virtual',
    last4: '5519',
    kind: 'linked',
    status: 'active',
    monthlySpendLimitCents: 400000n,
    cardHolder: 'Primary Personal',
    lockedMerchantHint: 'Apple, Spotify, International SaaS',
    colorAccent: 'slate',
  },

  // RMB Prepaid Virtual Card
  {
    id: 'vc-rmb-travel-prepaid',
    accountId: 'acc-rmb-suite',
    bank: 'RMB',
    label: 'RMB Dynamic Prepaid Travel & Mobility',
    last4: '6024',
    kind: 'prepaid',
    status: 'active',
    monthlySpendLimitCents: 300000n,
    prepaidBalanceCents: 48000n,
    autoReloadThresholdCents: 75000n,
    cardHolder: 'Primary Personal',
    lockedMerchantHint: 'Gautrain & Online Retail',
    colorAccent: 'amber',
  },
];

interface RawSeedTx {
  accountId: string;
  virtualCardId?: string;
  date: string;
  description: string;
  amountCents: bigint;
  balanceAfterCents?: bigint;
}

const RAW_SEED: RawSeedTx[] = [
  // ======================== AUGUST 2026 ========================
  // Standard Bank Prestige (Personal #1)
  {accountId: 'acc-sbsa-prestige', date: '2026-08-01', description: 'PRESTIGE ACC MONTHLY MANAGEMENT FEE', amountCents: -33000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-08-01', description: 'VALUABLE CARD LINKAGE FEE UCOUNT', amountCents: -3000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-08-02', description: 'DISCOVERY HEALTH MEDICAL SCHEME DEBIT', amountCents: -485000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-08-03', description: 'DISCOVERY VITALITY DEBIT ORDER', amountCents: -39900n},
  {accountId: 'acc-sbsa-prestige', date: '2026-08-04', description: 'AFRIHOST FIBRE VUMATEL 200MBPS', amountCents: -99900n},
  {accountId: 'acc-sbsa-prestige', virtualCardId: 'vc-sbsa-shyft-prepaid', date: '2026-08-05', description: 'NETFLIX.COM SANDTON ZA VC*8841', amountCents: -19900n},
  {accountId: 'acc-sbsa-prestige', date: '2026-08-07', description: 'SASWITCH ATM CASH WITHDRAWAL FEE', amountCents: -6500n},
  {accountId: 'acc-sbsa-prestige', virtualCardId: 'card-sbsa-prestige-physical', date: '2026-08-10', description: 'CHECKERS SIXTY60 ROSEBANK CARD*4829', amountCents: -148560n},
  {accountId: 'acc-sbsa-prestige', date: '2026-08-14', description: 'CITY OF JOHANNESBURG MUNICIPAL RATES', amountCents: -284000n},
  {accountId: 'acc-sbsa-prestige', virtualCardId: 'card-sbsa-prestige-physical', date: '2026-08-18', description: 'ENGEN OXFORD SERVICE STATION CARD*4829', amountCents: -132000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-08-25', description: 'SALARY REMUNERATION HIGHVELD HOLDINGS', amountCents: 7450000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-08-26', description: 'IB TRANSFER TO INVESTEC PRIVATE ACC', amountCents: -2200000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-08-27', description: 'OWN ACCOUNT TRANSFER TO SB PURESAVE 6305', amountCents: -600000n},

  // Standard Bank PureSave Money Market (Personal #2  -  Same Bank!)
  {accountId: 'acc-sbsa-puresave', date: '2026-08-27', description: 'TRF FROM STD BANK PRESTIGE 4821', amountCents: 600000n},
  {accountId: 'acc-sbsa-puresave', date: '2026-08-31', description: 'CREDIT INTEREST EARNED MONEY MARKET YIELD', amountCents: 54210n},

  // Standard Bank Business Current (Business  -  Highveld Studio (Pty) Ltd)
  {accountId: 'acc-sbsa-business', date: '2026-08-01', description: 'BUSINESS CURRENT ACCOUNT MONTHLY FEE', amountCents: -46500n},
  {accountId: 'acc-sbsa-business', date: '2026-08-02', description: 'BUSINESS ONLINE BOL FEE', amountCents: -15500n},
  {accountId: 'acc-sbsa-business', virtualCardId: 'vc-sbsa-biz-cloud-prepaid', date: '2026-08-06', description: 'XERO ACCOUNTING SA SUBSCRIPTION VC*7749', amountCents: -72500n},
  {accountId: 'acc-sbsa-business', virtualCardId: 'vc-sbsa-biz-cloud-prepaid', date: '2026-08-09', description: 'MICROSOFT 365 BUSINESS STANDARD VC*7749', amountCents: -124000n},
  {accountId: 'acc-sbsa-business', virtualCardId: 'card-sbsa-biz-director', date: '2026-08-15', description: 'BUILDERS WAREHOUSE RIVONIA BIZ*7712', amountCents: -289000n},
  {accountId: 'acc-sbsa-business', date: '2026-08-22', description: 'CLIENT RETAINER INVOICE SETTLEMENT', amountCents: 6400000n},

  // Investec Private Bank (Personal)
  {accountId: 'acc-investec-pb', date: '2026-08-01', description: 'INVESTEC PRIVATE BANK ACCOUNT FEE', amountCents: -63500n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-08-05', description: 'APPLE.COM/BILL ICLOUD STORAGE VC*5519', amountCents: -14900n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-08-06', description: 'NETFLIX.COM SUBSCRIPTION VC*5519', amountCents: -19900n},
  {accountId: 'acc-investec-pb', virtualCardId: 'card-investec-visa-physical', date: '2026-08-11', description: 'WOOLWORTHS FOOD MELROSE ARCH CARD*9108', amountCents: -239045n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-08-15', description: 'CURRENCY CONVERSION COMMISSION AWS USD', amountCents: -24850n},
  {accountId: 'acc-investec-pb', virtualCardId: 'card-investec-visa-physical', date: '2026-08-19', description: 'TASHAS MELROSE ARCH CARD*9108', amountCents: -89000n},
  {accountId: 'acc-investec-pb', date: '2026-08-27', description: 'TRF FROM STD BANK PRESTIGE 4821', amountCents: 2200000n},
  {accountId: 'acc-investec-pb', date: '2026-08-30', description: 'CREDIT INTEREST EARNED INVESTEC', amountCents: 74520n},

  // Investec Corporate Cash Manager (Business  -  Same Bank as Investec Private!)
  {accountId: 'acc-investec-biz-mm', date: '2026-08-31', description: 'CREDIT INTEREST EARNED COMMERCIAL CALL', amountCents: 141050n},

  // RMB Private Suite
  {accountId: 'acc-rmb-suite', date: '2026-08-01', description: 'RMB PRIVATE SUITE BUNDLE FEE', amountCents: -59500n},
  {accountId: 'acc-rmb-suite', date: '2026-08-03', description: 'MULTICHOICE DSTV PREMIUM DEBIT', amountCents: -92900n},
  {accountId: 'acc-rmb-suite', date: '2026-08-04', description: 'VIRGIN ACTIVE SA ALICE LANE', amountCents: -145000n},
  {accountId: 'acc-rmb-suite', date: '2026-08-09', description: 'VODACOM DEBIT ORDER CONTRACT', amountCents: -79900n},
  {accountId: 'acc-rmb-suite', date: '2026-08-16', description: 'OVERDRAFT INTEREST CHARGED FACILITY', amountCents: -48500n},
  {accountId: 'acc-rmb-suite', virtualCardId: 'vc-rmb-travel-prepaid', date: '2026-08-21', description: 'TAKEALOT.COM CAPE TOWN VC*6024', amountCents: -215000n},
  {accountId: 'acc-rmb-suite', date: '2026-08-24', description: 'ALLAN GRAY DIVIDEND DISTRIBUTION', amountCents: 1420000n},

  // ======================== SEPTEMBER 2026 ========================
  {accountId: 'acc-sbsa-prestige', date: '2026-09-01', description: 'PRESTIGE ACC MONTHLY MANAGEMENT FEE', amountCents: -33000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-09-01', description: 'VALUABLE CARD LINKAGE FEE UCOUNT', amountCents: -3000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-09-02', description: 'DISCOVERY HEALTH MEDICAL SCHEME DEBIT', amountCents: -485000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-09-03', description: 'DISCOVERY VITALITY DEBIT ORDER', amountCents: -39900n},
  {accountId: 'acc-sbsa-prestige', date: '2026-09-04', description: 'AFRIHOST FIBRE VUMATEL 200MBPS', amountCents: -99900n},
  {accountId: 'acc-sbsa-prestige', virtualCardId: 'vc-sbsa-shyft-prepaid', date: '2026-09-05', description: 'NETFLIX.COM SANDTON ZA VC*8841', amountCents: -19900n},
  {accountId: 'acc-sbsa-prestige', date: '2026-09-08', description: 'HONORARIUM FEE EARLY DEBIT ORDER', amountCents: -18500n},
  {accountId: 'acc-sbsa-prestige', virtualCardId: 'card-sbsa-prestige-physical', date: '2026-09-12', description: 'PICK N PAY NICOLWAY BRYANSTON CARD*4829', amountCents: -186030n},
  {accountId: 'acc-sbsa-prestige', date: '2026-09-14', description: 'CITY OF JOHANNESBURG MUNICIPAL RATES', amountCents: -291000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-09-19', description: 'ESKOM PREPAID ELECTRICITY TOKEN', amountCents: -150000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-09-25', description: 'SALARY REMUNERATION HIGHVELD HOLDINGS', amountCents: 7450000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-09-26', description: 'IB TRANSFER TO INVESTEC PRIVATE ACC', amountCents: -2500000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-09-27', description: 'IB TRANSFER TO RMB PRIVATE SUITE', amountCents: -850000n},

  {accountId: 'acc-sbsa-puresave', date: '2026-09-30', description: 'CREDIT INTEREST EARNED MONEY MARKET YIELD', amountCents: 55840n},

  {accountId: 'acc-sbsa-business', date: '2026-09-01', description: 'BUSINESS CURRENT ACCOUNT MONTHLY FEE', amountCents: -46500n},
  {accountId: 'acc-sbsa-business', date: '2026-09-02', description: 'BUSINESS ONLINE BOL FEE', amountCents: -15500n},
  {accountId: 'acc-sbsa-business', virtualCardId: 'vc-sbsa-biz-cloud-prepaid', date: '2026-09-06', description: 'XERO ACCOUNTING SA SUBSCRIPTION VC*7749', amountCents: -72500n},
  {accountId: 'acc-sbsa-business', virtualCardId: 'vc-sbsa-biz-cloud-prepaid', date: '2026-09-09', description: 'MICROSOFT 365 BUSINESS STANDARD VC*7749', amountCents: -124000n},
  {accountId: 'acc-sbsa-business', date: '2026-09-18', description: 'SARS EFILING EMP201 PAYE', amountCents: -1240000n},
  {accountId: 'acc-sbsa-business', date: '2026-09-25', description: 'CLIENT RETAINER INVOICE SETTLEMENT', amountCents: 6850000n},

  {accountId: 'acc-investec-pb', date: '2026-09-01', description: 'INVESTEC PRIVATE BANK ACCOUNT FEE', amountCents: -63500n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-09-05', description: 'APPLE.COM/BILL ICLOUD STORAGE VC*5519', amountCents: -14900n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-09-06', description: 'NETFLIX.COM SUBSCRIPTION VC*5519', amountCents: -19900n},
  {accountId: 'acc-investec-pb', virtualCardId: 'card-investec-visa-physical', date: '2026-09-10', description: 'WOOLWORTHS FOOD HYDE PARK CARD*9108', amountCents: -264000n},
  {accountId: 'acc-investec-pb', virtualCardId: 'card-investec-visa-physical', date: '2026-09-15', description: 'FLYSAFEAIR JNB TO CPT RETURN CARD*9108', amountCents: -342000n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-09-17', description: 'CURRENCY CONVERSION COMMISSION LONDON POS', amountCents: -39200n},
  {accountId: 'acc-investec-pb', date: '2026-09-26', description: 'TRF FROM STD BANK PRESTIGE 4821', amountCents: 2500000n},
  {accountId: 'acc-investec-pb', date: '2026-09-30', description: 'CREDIT INTEREST EARNED INVESTEC', amountCents: 79060n},

  {accountId: 'acc-investec-biz-mm', date: '2026-09-30', description: 'CREDIT INTEREST EARNED COMMERCIAL CALL', amountCents: 142800n},

  {accountId: 'acc-rmb-suite', date: '2026-09-01', description: 'RMB PRIVATE SUITE BUNDLE FEE', amountCents: -59500n},
  {accountId: 'acc-rmb-suite', date: '2026-09-03', description: 'MULTICHOICE DSTV PREMIUM DEBIT', amountCents: -92900n},
  {accountId: 'acc-rmb-suite', date: '2026-09-04', description: 'VIRGIN ACTIVE SA ALICE LANE', amountCents: -145000n},
  {accountId: 'acc-rmb-suite', date: '2026-09-09', description: 'VODACOM DEBIT ORDER CONTRACT', amountCents: -79900n},
  {accountId: 'acc-rmb-suite', date: '2026-09-16', description: 'OVERDRAFT INTEREST CHARGED FACILITY', amountCents: -46200n},
  {accountId: 'acc-rmb-suite', virtualCardId: 'vc-rmb-travel-prepaid', date: '2026-09-22', description: 'GAUTRAIN SANDTON STATION VC*6024', amountCents: -38000n},
  {accountId: 'acc-rmb-suite', date: '2026-09-28', description: 'TRF FROM STANDARD BANK OWN ACC', amountCents: 850000n},

  // ======================== OCTOBER 2026 ========================
  {accountId: 'acc-sbsa-prestige', date: '2026-10-01', description: 'PRESTIGE ACC MONTHLY MANAGEMENT FEE', amountCents: -33000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-10-01', description: 'VALUABLE CARD LINKAGE FEE UCOUNT', amountCents: -3000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-10-02', description: 'DISCOVERY HEALTH MEDICAL SCHEME DEBIT', amountCents: -485000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-10-03', description: 'DISCOVERY VITALITY DEBIT ORDER', amountCents: -39900n},
  {accountId: 'acc-sbsa-prestige', date: '2026-10-04', description: 'AFRIHOST FIBRE VUMATEL 200MBPS', amountCents: -99900n},
  {accountId: 'acc-sbsa-prestige', virtualCardId: 'vc-sbsa-shyft-prepaid', date: '2026-10-05', description: 'NETFLIX.COM SANDTON ZA VC*8841', amountCents: -19900n},
  {accountId: 'acc-sbsa-prestige', date: '2026-10-07', description: 'SASWITCH ATM CASH WITHDRAWAL FEE', amountCents: -6500n},
  {accountId: 'acc-sbsa-prestige', date: '2026-10-09', description: 'IMMEDIATE PAYMENT RTC FEE', amountCents: -5500n},
  {accountId: 'acc-sbsa-prestige', virtualCardId: 'card-sbsa-prestige-physical', date: '2026-10-13', description: 'CHECKERS SIXTY60 ROSEBANK CARD*4829', amountCents: -162080n},
  {accountId: 'acc-sbsa-prestige', date: '2026-10-14', description: 'CITY OF JOHANNESBURG MUNICIPAL RATES', amountCents: -289000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-10-18', description: 'DIS-CHEM PHARMACY ROSEBANK', amountCents: -74000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-10-25', description: 'SALARY REMUNERATION HIGHVELD HOLDINGS', amountCents: 7450000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-10-26', description: 'IB TRANSFER TO INVESTEC PRIVATE ACC', amountCents: -2000000n},

  {accountId: 'acc-sbsa-puresave', date: '2026-10-31', description: 'CREDIT INTEREST EARNED MONEY MARKET YIELD', amountCents: 56490n},

  {accountId: 'acc-sbsa-business', date: '2026-10-01', description: 'BUSINESS CURRENT ACCOUNT MONTHLY FEE', amountCents: -46500n},
  {accountId: 'acc-sbsa-business', date: '2026-10-02', description: 'BUSINESS ONLINE BOL FEE', amountCents: -15500n},
  {accountId: 'acc-sbsa-business', date: '2026-10-04', description: 'EFT BATCH FEE PAYROLL RUN', amountCents: -9500n},
  {accountId: 'acc-sbsa-business', virtualCardId: 'vc-sbsa-biz-cloud-prepaid', date: '2026-10-06', description: 'XERO ACCOUNTING SA SUBSCRIPTION VC*7749', amountCents: -72500n},
  {accountId: 'acc-sbsa-business', virtualCardId: 'vc-sbsa-biz-cloud-prepaid', date: '2026-10-09', description: 'MICROSOFT 365 BUSINESS STANDARD VC*7749', amountCents: -124000n},
  {accountId: 'acc-sbsa-business', virtualCardId: 'card-sbsa-biz-director', date: '2026-10-16', description: 'FLYSAFEAIR JNB TO DUR CLIENT VISIT BIZ*7712', amountCents: -245000n},
  {accountId: 'acc-sbsa-business', date: '2026-10-26', description: 'IB TRANSFER TO INVESTEC COMMERCIAL 9188', amountCents: -1800000n},
  {accountId: 'acc-sbsa-business', date: '2026-10-28', description: 'PAYFAST PAYOUT ECOMMERCE SETTLEMENT', amountCents: 7240000n},

  {accountId: 'acc-investec-pb', date: '2026-10-01', description: 'INVESTEC PRIVATE BANK ACCOUNT FEE', amountCents: -63500n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-10-05', description: 'APPLE.COM/BILL ICLOUD STORAGE VC*5519', amountCents: -14900n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-10-06', description: 'NETFLIX.COM SUBSCRIPTION VC*5519', amountCents: -19900n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-10-08', description: 'SPOTIFY SA SUBSCRIPTION VC*5519', amountCents: -6499n},
  {accountId: 'acc-investec-pb', virtualCardId: 'card-investec-visa-physical', date: '2026-10-11', description: 'WOOLWORTHS FOOD MELROSE ARCH CARD*9108', amountCents: -251000n},
  {accountId: 'acc-investec-pb', date: '2026-10-17', description: 'SWIFT TRANSFER FEE OFFSHORE BROKER', amountCents: -45000n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-10-21', description: 'UBER EATS JOHANNESBURG VC*5519', amountCents: -54000n},
  {accountId: 'acc-investec-pb', date: '2026-10-27', description: 'TRF FROM STD BANK PRESTIGE 4821', amountCents: 2000000n},
  {accountId: 'acc-investec-pb', date: '2026-10-31', description: 'CREDIT INTEREST EARNED INVESTEC', amountCents: 82815n},

  {accountId: 'acc-investec-biz-mm', date: '2026-10-27', description: 'TRF FROM STANDARD BANK BUSINESS 7710', amountCents: 1800000n},
  {accountId: 'acc-investec-biz-mm', date: '2026-10-31', description: 'CREDIT INTEREST EARNED COMMERCIAL CALL', amountCents: 148500n},

  {accountId: 'acc-rmb-suite', date: '2026-10-01', description: 'RMB PRIVATE SUITE BUNDLE FEE', amountCents: -59500n},
  {accountId: 'acc-rmb-suite', date: '2026-10-03', description: 'MULTICHOICE DSTV PREMIUM DEBIT', amountCents: -92900n},
  {accountId: 'acc-rmb-suite', date: '2026-10-04', description: 'VIRGIN ACTIVE SA ALICE LANE', amountCents: -145000n},
  {accountId: 'acc-rmb-suite', date: '2026-10-09', description: 'VODACOM DEBIT ORDER CONTRACT', amountCents: -79900n},
  {accountId: 'acc-rmb-suite', date: '2026-10-16', description: 'OVERDRAFT INTEREST CHARGED FACILITY', amountCents: -51000n},
  {accountId: 'acc-rmb-suite', date: '2026-10-19', description: 'SHELL SANDTON DRIVE FUEL', amountCents: -141000n},
  {accountId: 'acc-rmb-suite', date: '2026-10-23', description: 'OUTSURANCE SHORT TERM INSURANCE', amountCents: -189000n},

  // ======================== NOVEMBER 2026 ========================
  {accountId: 'acc-sbsa-prestige', date: '2026-11-01', description: 'PRESTIGE ACC MONTHLY MANAGEMENT FEE', amountCents: -35500n},
  {accountId: 'acc-sbsa-prestige', date: '2026-11-01', description: 'VALUABLE CARD LINKAGE FEE UCOUNT', amountCents: -3000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-11-02', description: 'DISCOVERY HEALTH MEDICAL SCHEME DEBIT', amountCents: -485000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-11-03', description: 'DISCOVERY VITALITY DEBIT ORDER', amountCents: -39900n},
  {accountId: 'acc-sbsa-prestige', date: '2026-11-04', description: 'AFRIHOST FIBRE VUMATEL 200MBPS', amountCents: -104900n},
  {accountId: 'acc-sbsa-prestige', virtualCardId: 'vc-sbsa-shyft-prepaid', date: '2026-11-05', description: 'NETFLIX.COM SANDTON ZA VC*8841', amountCents: -19900n},
  {accountId: 'acc-sbsa-prestige', date: '2026-11-06', description: 'UNPAID DEBIT ORDER FEE PENALTY', amountCents: -19500n},
  {accountId: 'acc-sbsa-prestige', date: '2026-11-08', description: 'SASWITCH ATM CASH WITHDRAWAL FEE', amountCents: -6500n},
  {accountId: 'acc-sbsa-prestige', virtualCardId: 'vc-sbsa-shyft-prepaid', date: '2026-11-11', description: 'CHECKERS SIXTY60 ROSEBANK VC*8841', amountCents: -174020n},
  {accountId: 'acc-sbsa-prestige', date: '2026-11-14', description: 'CITY OF JOHANNESBURG MUNICIPAL RATES', amountCents: -294000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-11-19', description: 'ESKOM PREPAID ELECTRICITY TOKEN', amountCents: -160000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-11-25', description: 'SALARY REMUNERATION HIGHVELD HOLDINGS', amountCents: 7650000n},
  {accountId: 'acc-sbsa-prestige', date: '2026-11-26', description: 'IB TRANSFER TO INVESTEC PRIVATE ACC', amountCents: -2400000n},

  {accountId: 'acc-sbsa-puresave', date: '2026-11-30', description: 'CREDIT INTEREST EARNED MONEY MARKET YIELD', amountCents: 57120n},

  {accountId: 'acc-sbsa-business', date: '2026-11-01', description: 'BUSINESS CURRENT ACCOUNT MONTHLY FEE', amountCents: -49500n},
  {accountId: 'acc-sbsa-business', date: '2026-11-02', description: 'BUSINESS ONLINE BOL FEE', amountCents: -15500n},
  {accountId: 'acc-sbsa-business', virtualCardId: 'vc-sbsa-biz-cloud-prepaid', date: '2026-11-06', description: 'XERO ACCOUNTING SA SUBSCRIPTION VC*7749', amountCents: -78500n},
  {accountId: 'acc-sbsa-business', virtualCardId: 'vc-sbsa-biz-cloud-prepaid', date: '2026-11-09', description: 'MICROSOFT 365 BUSINESS STANDARD VC*7749', amountCents: -124000n},
  {accountId: 'acc-sbsa-business', date: '2026-11-15', description: 'SARS EFILING VAT201 SETTLEMENT', amountCents: -1680000n},
  {accountId: 'acc-sbsa-business', virtualCardId: 'card-sbsa-biz-director', date: '2026-11-19', description: 'ISTORE SANDTON WORKSTATION UPGRADE BIZ*7712', amountCents: -849900n},
  {accountId: 'acc-sbsa-business', date: '2026-11-27', description: 'CLIENT RETAINER INVOICE SETTLEMENT', amountCents: 7850000n},

  {accountId: 'acc-investec-pb', date: '2026-11-01', description: 'INVESTEC PRIVATE BANK ACCOUNT FEE', amountCents: -63500n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-11-05', description: 'APPLE.COM/BILL ICLOUD STORAGE VC*5519', amountCents: -14900n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-11-06', description: 'NETFLIX.COM SUBSCRIPTION VC*5519', amountCents: -19900n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-11-08', description: 'SPOTIFY SA SUBSCRIPTION VC*5519', amountCents: -6499n},
  {accountId: 'acc-investec-pb', virtualCardId: 'card-investec-visa-physical', date: '2026-11-12', description: 'WOOLWORTHS FOOD MELROSE ARCH CARD*9108', amountCents: -278090n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-11-16', description: 'CURRENCY CONVERSION COMMISSION DUBAI POS', amountCents: -31500n},
  {accountId: 'acc-investec-pb', virtualCardId: 'vc-investec-saas-linked', date: '2026-11-20', description: 'TAKEALOT.COM BLACK FRIDAY VC*5519', amountCents: -349900n},
  {accountId: 'acc-investec-pb', date: '2026-11-26', description: 'TRF FROM STD BANK PRESTIGE 4821', amountCents: 2400000n},
  {accountId: 'acc-investec-pb', date: '2026-11-29', description: 'RMB PRIVATE TRF LIQUIDITY TOPUP', amountCents: 1200000n},
  {accountId: 'acc-investec-pb', date: '2026-11-30', description: 'CREDIT INTEREST EARNED INVESTEC', amountCents: 86450n},

  {accountId: 'acc-investec-biz-mm', date: '2026-11-30', description: 'CREDIT INTEREST EARNED COMMERCIAL CALL', amountCents: 151280n},

  {accountId: 'acc-rmb-suite', date: '2026-11-01', description: 'RMB PRIVATE SUITE BUNDLE FEE', amountCents: -59500n},
  {accountId: 'acc-rmb-suite', date: '2026-11-03', description: 'MULTICHOICE DSTV PREMIUM DEBIT', amountCents: -97900n},
  {accountId: 'acc-rmb-suite', date: '2026-11-04', description: 'VIRGIN ACTIVE SA ALICE LANE', amountCents: -145000n},
  {accountId: 'acc-rmb-suite', date: '2026-11-09', description: 'VODACOM DEBIT ORDER CONTRACT', amountCents: -79900n},
  {accountId: 'acc-rmb-suite', date: '2026-11-16', description: 'OVERDRAFT INTEREST CHARGED FACILITY', amountCents: -49500n},
  {accountId: 'acc-rmb-suite', date: '2026-11-23', description: 'OUTSURANCE SHORT TERM INSURANCE', amountCents: -189000n},
  {accountId: 'acc-rmb-suite', date: '2026-11-24', description: 'EASY EQUITIES DIVIDEND PAYOUT', amountCents: 1950000n},
  {accountId: 'acc-rmb-suite', date: '2026-11-28', description: 'IB TRANSFER TO INVESTEC 9104', amountCents: -1200000n},
];

export const SEED_TRANSACTIONS: Transaction[] = RAW_SEED.map((raw, idx) => {
  const cls = classifyTransaction(raw.description, raw.amountCents);
  const initialTags = inferInitialSeedTags(raw.description, raw.accountId);
  return {
    id: `seed-tx-${idx + 1}`,
    accountId: raw.accountId,
    virtualCardId: raw.virtualCardId,
    date: raw.date,
    description: raw.description,
    normalizedMerchant: cls.normalizedMerchant,
    amountCents: raw.amountCents,
    balanceAfterCents: raw.balanceAfterCents,
    category: cls.category,
    feeSubType: cls.feeSubType,
    isRecurringFee: cls.isRecurringFee,
    isSubscription: cls.isSubscription,
    sourceFormat: 'seed',
    tags: initialTags,
  };
});
