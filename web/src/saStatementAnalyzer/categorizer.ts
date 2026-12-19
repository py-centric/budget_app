// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
import type {FeeSubType, MerchantCategory} from './types.ts';

export interface ClassificationResult {
  normalizedMerchant: string;
  category: MerchantCategory;
  feeSubType: FeeSubType;
  isRecurringFee: boolean;
  isSubscription: boolean;
}

interface Rule {
  pattern: RegExp;
  merchant: string;
  category: MerchantCategory;
  feeSubType?: FeeSubType;
  isRecurringFee?: boolean;
  isSubscription?: boolean;
}

const SA_CLASSIFICATION_RULES: Rule[] = [
  // 1. Bank Fees  -  Monthly Admin / Bundle Fees
  {
    pattern: /PRESTIGE\s*(ACC|ACCOUNT|BUNDLE)?\s*FEE|MONTHLY\s*MANAGEMENT\s*FEE|STANDARD\s*BANK\s*ADMIN\s*FEE/i,
    merchant: 'Standard Bank Monthly Bundle Fee',
    category: 'Bank Fees',
    feeSubType: 'Monthly Admin Fee',
    isRecurringFee: true,
  },
  {
    pattern: /PRIVATE\s*BANK\s*(ACCOUNT|ACC|MONTHLY)\s*FEE|INVESTEC\s*SERVICE\s*FEE/i,
    merchant: 'Investec Private Bank Fee',
    category: 'Bank Fees',
    feeSubType: 'Monthly Admin Fee',
    isRecurringFee: true,
  },
  {
    pattern: /RMB\s*PRIVATE\s*(BANK|SUITE)\s*(BUNDLE\s*)?FEE|EBANKING\s*PRIVATE\s*SUITE|FACILITY\s*SERVICE\s*FEE/i,
    merchant: 'RMB Private Suite Monthly Fee',
    category: 'Bank Fees',
    feeSubType: 'Monthly Admin Fee',
    isRecurringFee: true,
  },
  {
    pattern: /BUSINESS\s*(CURRENT|CHEQUE|PLATINUM|BUNDLE|ACCOUNT)(\s*(ACC|ACCOUNT))?\s*(MONTHLY\s*)?FEE|BUSINESS\s*ONLINE\s*(BOL\s*)?FEE|COMMERCIAL\s*ADMIN\s*FEE/i,
    merchant: 'Business Account & BOL Monthly Fee',
    category: 'Bank Fees',
    feeSubType: 'Monthly Admin Fee',
    isRecurringFee: true,
  },
  {
    pattern: /MONTHLY\s*(ACCOUNT|ADMIN|SERVICE|BUNDLE)\s*FEE|CAPITEC\s*MONTHLY\s*FEE|FNB\s*PREMIER\s*FEE|NEDBANK\s*SAVVY\s*FEE/i,
    merchant: 'Monthly Account Admin Fee',
    category: 'Bank Fees',
    feeSubType: 'Monthly Admin Fee',
    isRecurringFee: true,
  },

  // 2. Bank Fees  -  ATM / SASWITCH
  {
    pattern: /SASWITCH|OTHER\s*BANK\s*ATM|OUT[\s-]*OF[\s-]*BUNDLE\s*ATM|AUTOBANK\s*CASH\s*WITHDRAWAL\s*FEE|CASH\s*WITHDRAWAL\s*FEE|CASH\s*DEPOSIT\s*FEE/i,
    merchant: 'ATM / SASWITCH Cash Fee',
    category: 'Bank Fees',
    feeSubType: 'Out-of-Bundle ATM / SASWITCH',
    isRecurringFee: false,
  },

  // 3. Bank Fees  -  Penalty / Honorarium / Unpaid
  {
    pattern: /HONORARIUM\s*FEE|UNPAID\s*(DEBIT\s*ORDER|ITEM)\s*FEE|INSUFFICIENT\s*FUNDS\s*FEE|PENALTY\s*FEE|OVERLIMIT\s*FEE|DECLINED\s*AUTH\s*FEE/i,
    merchant: 'Honorarium & Penalty Fee',
    category: 'Bank Fees',
    feeSubType: 'Penalty / Honorarium',
    isRecurringFee: false,
  },

  // 4. Bank Fees  -  Forex / SWIFT / International Commission
  {
    pattern: /CURRENCY\s*CONV(ERSION)?\s*(FEE|COMMISSION)|INTL\s*POS\s*FEE|FOREIGN\s*EXCHANGE\s*(FEE|COMMISSION)|SWIFT\s*(TRANSFER\s*)?FEE|CROSS\s*BORDER\s*FEE/i,
    merchant: 'International Forex & SWIFT Fee',
    category: 'Bank Fees',
    feeSubType: 'International / Forex Fee',
    isRecurringFee: false,
  },

  // 5. Bank Fees  -  Transaction / RTC / Merchant POS / Notification Fees
  {
    pattern: /IMMEDIATE\s*PAYMENT\s*FEE|PAYSHAP\s*FEE|RTC\s*(PAYMENT\s*)?FEE|SMS\s*NOTIFICATION\s*FEE|CARD\s*(REPLACEMENT|DELIVERY|SERVICE)\s*FEE|VALUABLE\s*CARD\s*LINKAGE\s*FEE|EBUCKS\s*LINKAGE\s*FEE|REWARDS\s*LINKAGE\s*FEE|YOCO\s*MERCHANT\s*FEE|PAYFAST\s*FEE|EFT\s*BATCH\s*FEE/i,
    merchant: 'Transaction & Merchant Service Fee',
    category: 'Bank Fees',
    feeSubType: 'Transaction / Service Fee',
    isRecurringFee: true,
  },

  // 6. Interest & Finance Charges
  {
    pattern: /OVERDRAFT\s*INTEREST|DEBIT\s*INTEREST|FINANCE\s*CHARGE|INTEREST\s*CHARGED|CREDIT\s*FACILITY\s*INTEREST/i,
    merchant: 'Overdraft & Facility Interest',
    category: 'Interest & Finance',
    feeSubType: 'Debit / Overdraft Interest',
    isRecurringFee: true,
  },
  {
    pattern: /CREDIT\s*INTEREST|INTEREST\s*(RECEIVED|EARNED)|MONEY\s*MARKET\s*YIELD/i,
    merchant: 'Credit Interest Earned',
    category: 'Income & Dividends',
    feeSubType: 'Credit Interest Earned',
    isRecurringFee: false,
  },

  // 7. Inter-Account Transfers
  {
    pattern: /INTER[\s-]*ACCOUNT\s*TRANSFER|IB\s*TRANSFER\s*(TO|FROM)|TRF\s*(TO|FROM)\s*(INVESTEC|STD\s*BANK|STANDARD\s*BANK|RMB|FNB|CAPITEC|SAVINGS|OWN)|OWN\s*ACCOUNT\s*TRANSFER|RTC\s*OWN\s*TRF/i,
    merchant: 'Inter-Account Transfer',
    category: 'Inter-Account Transfer',
  },

  // 8. Subscriptions & Digital Media
  {
    pattern: /MULTICHOICE|DSTV/i,
    merchant: 'MultiChoice DStv',
    category: 'Subscriptions & Media',
    isSubscription: true,
  },
  {
    pattern: /SHOWMAX/i,
    merchant: 'Showmax',
    category: 'Subscriptions & Media',
    isSubscription: true,
  },
  {
    pattern: /NETFLIX/i,
    merchant: 'Netflix SA',
    category: 'Subscriptions & Media',
    isSubscription: true,
  },
  {
    pattern: /SPOTIFY/i,
    merchant: 'Spotify SA',
    category: 'Subscriptions & Media',
    isSubscription: true,
  },
  {
    pattern: /APPLE\.COM\/BILL|ICLOUD/i,
    merchant: 'Apple iCloud & Services',
    category: 'Subscriptions & Media',
    isSubscription: true,
  },
  {
    pattern: /YOUTUBE\s*PREMIUM|GOOGLE\s*\*GOOGLE\s*ONE/i,
    merchant: 'Google / YouTube Premium',
    category: 'Subscriptions & Media',
    isSubscription: true,
  },
  {
    pattern: /VIRGIN\s*ACTIVE|PLANET\s*FITNESS/i,
    merchant: 'Virgin Active SA',
    category: 'Subscriptions & Media',
    isSubscription: true,
  },
  {
    pattern: /CHATGPT|OPENAI|CLAUDE\.AI|GITHUB|MICROSOFT\s*365|ADOBE|XERO|SAGE\s*(ONE|ACCOUNTING)|SLACK|GOOGLE\s*WORKSPACE|AWS\s*EMEA/i,
    merchant: 'Software & Cloud Subscription',
    category: 'Subscriptions & Media',
    isSubscription: true,
  },

  // 9. Healthcare & Insurance (SA staples)
  {
    pattern: /DISCOVERY\s*VITALITY/i,
    merchant: 'Discovery Vitality',
    category: 'Healthcare & Insurance',
    isSubscription: true,
  },
  {
    pattern: /DISCOVERY\s*HEALTH|BONITAS|MOMENTUM\s*HEALTH/i,
    merchant: 'Discovery Health Medical Scheme',
    category: 'Healthcare & Insurance',
    isSubscription: true,
  },
  {
    pattern: /OUTSURANCE|SANTAM|NAKED\s*INSURANCE|DISCOVERY\s*INSURE|OLD\s*MUTUAL|SANLAM/i,
    merchant: 'Short-Term & Life Insurance',
    category: 'Healthcare & Insurance',
    isSubscription: true,
  },
  {
    pattern: /DIS[\s-]*CHEM|CLICKS/i,
    merchant: 'Dis-Chem / Clicks Pharmacy',
    category: 'Healthcare & Insurance',
  },

  // 10. Utilities & Telecoms
  {
    pattern: /AFRIHOST|VOX\s*TELECOM|WEBAFRICA|COOL\s*IDEAS|VUMATEL|OPENSLERVE/i,
    merchant: 'Afrihost Fibre Internet',
    category: 'Utilities & Telecoms',
    isSubscription: true,
  },
  {
    pattern: /VODACOM|MTN\s*SP|CELL\s*C|TELKOM|RAIN\s*5G/i,
    merchant: 'Mobile Telecoms (Vodacom / MTN)',
    category: 'Utilities & Telecoms',
    isSubscription: true,
  },
  {
    pattern: /ESKOM|PREPAID\s*ELECTRICITY|CITY\s*POWER/i,
    merchant: 'Electricity / Eskom Prepaid',
    category: 'Utilities & Telecoms',
  },

  // 11. Taxes & Municipal
  {
    pattern: /CITY\s*OF\s*(JOHANNESBURG|CAPE\s*TOWN|TSHWANE)|ETHEKWINI|MUNICIPAL\s*RATES/i,
    merchant: 'Municipal Rates & Water',
    category: 'Taxes & Municipal',
  },
  {
    pattern: /SARS\s*(EFILING|PAYE|EMP201|VAT201|PROVISIONAL|ITA)|CIPC\s*ANNUAL\s*RETURN/i,
    merchant: 'SARS eFiling & Statutory Tax',
    category: 'Taxes & Municipal',
  },

  // 12. Groceries & Household
  {
    pattern: /WOOLWORTHS\s*FOOD|WOOLWORTHS/i,
    merchant: 'Woolworths',
    category: 'Groceries & Household',
  },
  {
    pattern: /CHECKERS\s*SIXTY60|CHECKERS|SHOPRITE/i,
    merchant: 'Checkers / Sixty60',
    category: 'Groceries & Household',
  },
  {
    pattern: /PICK\s*N\s*PAY|PNP\s*ASAP/i,
    merchant: 'Pick n Pay',
    category: 'Groceries & Household',
  },
  {
    pattern: /SPAR|SUPERSPAR|KWIKSPAR|FOOD\s*LOVER/i,
    merchant: 'SPAR / Food Lover’s',
    category: 'Groceries & Household',
  },

  // 13. Transport & Travel
  {
    pattern: /GAUTRAIN/i,
    merchant: 'Gautrain',
    category: 'Transport & Travel',
  },
  {
    pattern: /UBER\s*EATS|MR\s*D\s*FOOD/i,
    merchant: 'Uber Eats / Mr D',
    category: 'Dining & Lifestyle',
  },
  {
    pattern: /UBER|BOLT/i,
    merchant: 'Uber SA',
    category: 'Transport & Travel',
  },
  {
    pattern: /ENGEN|SHELL|SASOL|BP\s*|CALTEX|ASTRON|SANRAL\s*ETOLL/i,
    merchant: 'Fuel & Toll Service',
    category: 'Transport & Travel',
  },
  {
    pattern: /FLYSAA|AIRLINK|FLYSAFEAIR|LIFT\s*AIRLINE/i,
    merchant: 'Domestic Flights (Lift / Safair)',
    category: 'Transport & Travel',
  },

  // 14. Dining & Lifestyle
  {
    pattern: /VIDA\s*E\s*CAFFE|SEATTLE\s*COFFEE|BOOTLEGGER|TASHAS|NANDOS|SPUR|OCEAN\s*BASKET|ROCOMAMAS|MUGG\s*&\s*BEAN/i,
    merchant: 'Restaurants & Coffee',
    category: 'Dining & Lifestyle',
  },

  // 15. Shopping & Retail
  {
    pattern: /TAKEALOT|SUPERBALIST|MAKRO|BUILDERS\s*WAREHOUSE|ISTORE|INCREDIBLE\s*CONNECTION|EXCLUSIVE\s*BOOKS/i,
    merchant: 'Takealot & Retail',
    category: 'Shopping & Retail',
  },

  // 16. Income & Dividends
  {
    pattern: /SALARY|PAYROLL|REMUNERATION|DIVIDEND|EASY\s*EQUITIES\s*PAYOUT|ALLAN\s*GRAY\s*DIST|EXECUTIVE\s*REM|INVOICE\s*SETTLEMENT|CLIENT\s*RETAINER|PAYFAST\s*PAYOUT|YOCO\s*PAYOUT/i,
    merchant: 'Salary, Business & Dividend Income',
    category: 'Income & Dividends',
  },
];

export function classifyTransaction(description: string, amountCents: bigint): ClassificationResult {
  const clean = description.trim().replace(/\s+/g, ' ');

  for (const rule of SA_CLASSIFICATION_RULES) {
    if (rule.pattern.test(clean)) {
      // Disambiguate debit vs credit interest if needed
      if (rule.category === 'Interest & Finance' && amountCents > 0n) {
        return {
          normalizedMerchant: 'Credit Interest Earned',
          category: 'Income & Dividends',
          feeSubType: 'Credit Interest Earned',
          isRecurringFee: false,
          isSubscription: false,
        };
      }

      return {
        normalizedMerchant: rule.merchant,
        category: rule.category,
        feeSubType: rule.feeSubType ?? null,
        isRecurringFee: Boolean(rule.isRecurringFee),
        isSubscription: Boolean(rule.isSubscription),
      };
    }
  }

  // Fallback heuristics
  if (/\bFEE\b|\bCOMMISSION\b|\bCHARGE\b/i.test(clean) && amountCents < 0n) {
    return {
      normalizedMerchant: cleanTitle(clean),
      category: 'Bank Fees',
      feeSubType: 'Transaction / Service Fee',
      isRecurringFee: false,
      isSubscription: false,
    };
  }

  if (amountCents > 0n) {
    return {
      normalizedMerchant: cleanTitle(clean),
      category: 'Income & Dividends',
      feeSubType: null,
      isRecurringFee: false,
      isSubscription: false,
    };
  }

  return {
    normalizedMerchant: cleanTitle(clean),
    category: 'Other',
    feeSubType: null,
    isRecurringFee: false,
    isSubscription: false,
  };
}

function cleanTitle(raw: string): string {
  const stripped = raw
    .replace(/POS\s*PURCHASE|CARD\s*PURCHASE|DEBIT\s*ORDER|MAGTAPE\s*DEBIT/gi, '')
    .replace(/\b\d{4,}\b/g, '')
    .trim();
  if (!stripped) return raw.slice(0, 32);
  return stripped
    .toLowerCase()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase())
    .slice(0, 38);
}
