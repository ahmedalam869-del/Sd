export type JurisdictionStatus = 'Licensed / Regulated' | 'Permitted' | 'Restricted';

export type JurisdictionRegion =
  | 'Middle East'
  | 'Europe'
  | 'North America'
  | 'Asia-Pacific'
  | 'Latin America'
  | 'Africa'
  | 'Offshore';

export interface CountryJurisdictionLaw {
  id: string;
  country: string;
  isoCode: string;
  region: JurisdictionRegion;
  regulator: string;
  status: JurisdictionStatus;
  kycRequired: string;
  stakingRule: string;
  taxSummary: string;
  keyStatutes: string[];
  complianceNotes: string;
  lastReviewed: string;
}

export const JURISDICTION_LAWS: CountryJurisdictionLaw[] = [
  {
    id: 'ae',
    country: 'United Arab Emirates',
    isoCode: 'AE',
    region: 'Middle East',
    regulator: 'VARA (Dubai) · FSRA (ADGM) · SCA (Federal)',
    status: 'Licensed / Regulated',
    kycRequired: 'Mandatory KYC / KYB & Travel Rule',
    stakingRule:
      'Virtual asset staking and yield programs are permitted when offered by VARA- or FSRA-licensed Virtual Asset Service Providers with clear risk and lock-up disclosures.',
    taxSummary:
      '0% personal capital gains and income tax on individual crypto staking returns; 9% corporate tax applies only to qualifying business profits above AED 375,000.',
    keyStatutes: [
      'Dubai Law No. 4 of 2022 (VARA)',
      'Cabinet Resolution No. 111 of 2022',
      'ADGM FSMR Virtual Asset Framework',
    ],
    complianceNotes:
      'Members operating from Dubai or Abu Dhabi must use verified wallets and retain transaction histories for source-of-funds checks on withdrawals exceeding AED 55,000.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'us',
    country: 'United States',
    isoCode: 'US',
    region: 'North America',
    regulator: 'SEC · CFTC · FinCEN · State Money Transmitters',
    status: 'Restricted',
    kycRequired: 'Strict KYC, SSN/TIN & FinCEN Travel Rule',
    stakingRule:
      'Custodial staking-as-a-service programs face federal securities scrutiny under the Howey test; accredited investor or self-custodial validation structures may be required depending on state.',
    taxSummary:
      'Staking rewards are taxed as ordinary income at fair market value upon receipt (IRS Rev. Rul. 2023-14), with capital gains/losses on subsequent disposal.',
    keyStatutes: [
      'Bank Secrecy Act (FinCEN AML)',
      'Securities Act of 1933 / Exchange Act of 1934',
      'IRS Revenue Ruling 2023-14 & Form 1099-DA',
    ],
    complianceNotes:
      'US residents must report all staking yields and token credits (including SLV rewards) on annual tax filings. Certain state restrictions apply (e.g., NY BitLicense).',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'gb',
    country: 'United Kingdom',
    isoCode: 'GB',
    region: 'Europe',
    regulator: 'Financial Conduct Authority (FCA) · HMRC',
    status: 'Licensed / Regulated',
    kycRequired: 'FCA AML Registration & Financial Promotion Rules',
    stakingRule:
      'Cryptoasset staking is permitted under UK Treasury definitions distinguishing qualifying staking from collective investment schemes when disclosures meet FCA Consumer Duty.',
    taxSummary:
      'Staking rewards are generally treated as miscellaneous income by HMRC upon receipt, and Capital Gains Tax applies when tokens are disposed above the annual allowance.',
    keyStatutes: [
      'Financial Services and Markets Act 2023',
      'FCA Financial Promotions Regime (PS23/6)',
      'Money Laundering Regulations 2017 (MLRs)',
    ],
    complianceNotes:
      'UK members are advised to export annual CSV ledgers from the Transactions page for HMRC Self Assessment reporting.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'de',
    country: 'Germany',
    isoCode: 'DE',
    region: 'Europe',
    regulator: 'BaFin · European Securities and Markets Authority (ESMA)',
    status: 'Licensed / Regulated',
    kycRequired: 'Full KYC under MiCA & GwG (German AML Act)',
    stakingRule:
      'Custody and staking services require BaFin / MiCA CASP authorization. Direct member-managed staking allocations are lawful under transparent terms.',
    taxSummary:
      'Staking rewards above EUR 256/year are taxed at personal income rates. Crypto held longer than 12 months qualifies for 0% capital gains tax upon sale.',
    keyStatutes: [
      'EU MiCA Regulation (EU) 2023/1114',
      'German Banking Act (KWG) & Kryptomärkteaufsichtsgesetz',
      'BMF Circular on Virtual Currencies (§ 23 EStG)',
    ],
    complianceNotes:
      'German residents should keep exact acquisition and payout timestamps for 12-month holding period verification.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'fr',
    country: 'France',
    isoCode: 'FR',
    region: 'Europe',
    regulator: 'Autorité des Marchés Financiers (AMF) · ACPR',
    status: 'Licensed / Regulated',
    kycRequired: 'DASP / MiCA CASP Verification & KYC',
    stakingRule:
      'Staking services fall under EU MiCA and French PACTE framework; platforms serving French residents must follow AMF marketing and custody safeguards.',
    taxSummary:
      'Occasional individual digital asset gains are taxed at the 30% PFU flat tax (12.8% income + 17.2% social levies); crypto-to-crypto swaps remain tax-deferred.',
    keyStatutes: [
      'EU MiCA Regulation (EU) 2023/1114',
      'PACTE Law (Article L.54-10-1 CMF)',
      'Article 150 VH bis French Tax Code',
    ],
    complianceNotes:
      'Foreign-held digital asset accounts must be declared annually on Form 3916-bis alongside Form 2086.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'ch',
    country: 'Switzerland',
    isoCode: 'CH',
    region: 'Europe',
    regulator: 'FINMA (Swiss Financial Market Supervisory Authority)',
    status: 'Permitted',
    kycRequired: 'AMLA Verification & Self-Custody Address Proof',
    stakingRule:
      'Staking and tokenized utility credits are permitted under Switzerland’s DLT Act when customer assets remain segregated and non-bank custody rules are respected.',
    taxSummary:
      'Private capital gains are tax-free for non-professional investors; staking rewards count as taxable income and holdings are subject to cantonal wealth tax.',
    keyStatutes: [
      'Swiss DLT Act (Federal Act on Adaptation of Law to DLT)',
      'Anti-Money Laundering Act (AMLA / GwG)',
      'FINMA Guidance 08/2023 on Staking',
    ],
    complianceNotes:
      'Keep year-end portfolio snapshots (Dec 31 balances) for Swiss cantonal wealth tax declarations.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'sg',
    country: 'Singapore',
    isoCode: 'SG',
    region: 'Asia-Pacific',
    regulator: 'Monetary Authority of Singapore (MAS)',
    status: 'Licensed / Regulated',
    kycRequired: 'PSA KYC / Enhanced Due Diligence',
    stakingRule:
      'Retail staking and yield incentives may not be marketed broadly to Singapore retail customers without a MAS Major Payment Institution license and risk assessment.',
    taxSummary:
      '0% capital gains tax on long-term digital token investments; recurring staking or referral income carried on as a trade may be subject to income tax.',
    keyStatutes: [
      'Payment Services Act 2019 (PSA)',
      'MAS Guidelines on Consumer Protection (PS-G03)',
      'Financial Services and Markets Act 2022',
    ],
    complianceNotes:
      'Singapore members must ensure compliance with MAS retail leverage and promotional restrictions.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'jp',
    country: 'Japan',
    isoCode: 'JP',
    region: 'Asia-Pacific',
    regulator: 'Financial Services Agency (FSA) · JVCEA',
    status: 'Licensed / Regulated',
    kycRequired: 'Strict eKYC & Cold-Wallet Segregation',
    stakingRule:
      'Crypto asset custody and staking require registration as a Crypto Asset Exchange Service Provider (CAESP) with 95% cold-wallet asset segregation.',
    taxSummary:
      'Individual crypto and staking profits are classified as miscellaneous income (progressive rates up to 55% including inhabitant tax).',
    keyStatutes: [
      'Payment Services Act (Amended 2023)',
      'Financial Instruments and Exchange Act (FIEA)',
      'Act on Prevention of Transfer of Criminal Proceeds',
    ],
    complianceNotes:
      'Only FSA-listed tokens and approved stablecoins (USDC/JPY-backed) may be offered domestically by licensed CAESPs.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'hk',
    country: 'Hong Kong',
    isoCode: 'HK',
    region: 'Asia-Pacific',
    regulator: 'Securities and Futures Commission (SFC) · HKMA',
    status: 'Licensed / Regulated',
    kycRequired: 'VATP KYC & Suitability Assessment',
    stakingRule:
      'SFC permits licensed Virtual Asset Trading Platforms to offer staking only under strict custody, slashing-protection, and disclosure approvals.',
    taxSummary:
      'No capital gains tax on non-business crypto holdings; corporate or trading-business profits derived in Hong Kong are subject to Profits Tax.',
    keyStatutes: [
      'Anti-Money Laundering and Counter-Terrorist Financing Ordinance (AMLO)',
      'SFC Guidelines for Virtual Asset Trading Platform Operators',
      'Stablecoins Ordinance (HKMA)',
    ],
    complianceNotes:
      'Retail members should verify token eligibility and maintain KYC currency before initiating large withdrawals.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'ca',
    country: 'Canada',
    isoCode: 'CA',
    region: 'North America',
    regulator: 'Canadian Securities Administrators (CSA) · FINTRAC',
    status: 'Restricted',
    kycRequired: 'FINTRAC MSB KYC & Large Virtual Currency Reporting',
    stakingRule:
      'CSA treats custodial staking and yield-bearing crypto contracts as investment contracts requiring Crypto Trading Platform registration and investor limits.',
    taxSummary:
      'CRA taxes staking rewards as business or investment income upon receipt, and 50% (or applicable inclusion rate) of capital gains upon disposition.',
    keyStatutes: [
      'CSA Staff Notice 21-332 (Crypto Asset Trading Platforms)',
      'PCMLTFA (FINTRAC Virtual Currency MSB Rules)',
      'Income Tax Act (Canada)',
    ],
    complianceNotes:
      'Residents in Ontario and Quebec face stricter provincial investment caps and stablecoin restrictions.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'au',
    country: 'Australia',
    isoCode: 'AU',
    region: 'Asia-Pacific',
    regulator: 'ASIC · AUSTRAC · Australian Taxation Office (ATO)',
    status: 'Permitted',
    kycRequired: 'AUSTRAC Digital Currency Exchange (DCE) KYC',
    stakingRule:
      'Staking is permitted; platforms offering pooled yield or custody products must hold an Australian Financial Services Licence (AFSL) under Treasury reforms.',
    taxSummary:
      'ATO treats staking rewards as ordinary income at receipt value and assesses Capital Gains Tax (with 50% discount for assets held >12 months) on disposal.',
    keyStatutes: [
      'Corporations Act 2001 (Digital Asset Platforms Framework)',
      'AML/CTF Act 2006 (AUSTRAC)',
      'ATO Crypto Asset Staking Tax Guidance',
    ],
    complianceNotes:
      'Export complete CSV payout logs to calculate AUD cost-basis at each staking reward timestamp.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'in',
    country: 'India',
    isoCode: 'IN',
    region: 'Asia-Pacific',
    regulator: 'FIU-IND · Ministry of Finance · RBI',
    status: 'Restricted',
    kycRequired: 'Mandatory Aadhaar/PAN KYC & FIU-IND Registration',
    stakingRule:
      'Virtual Digital Assets (VDAs) are lawful to hold and stake, but platforms serving Indian residents must register as Reporting Entities with FIU-IND under PMLA.',
    taxSummary:
      'Flat 30% tax on VDA gains under Section 115BBH (no deductions except cost of acquisition) plus 1% TDS under Section 194S on eligible transfers.',
    keyStatutes: [
      'Finance Act 2022 — Section 115BBH & 194S (Income Tax Act)',
      'Prevention of Money Laundering Act (PMLA) Notification 2023',
      'FIU-IND AML/CFT Guidelines for VDA Service Providers',
    ],
    complianceNotes:
      'Losses from one VDA cannot be offset against gains from another VDA or other income sources under Indian tax law.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'sa',
    country: 'Saudi Arabia',
    isoCode: 'SA',
    region: 'Middle East',
    regulator: 'Saudi Central Bank (SAMA) · Capital Market Authority (CMA)',
    status: 'Restricted',
    kycRequired: 'SAMA Banking Restrictions & AML Law Compliance',
    stakingRule:
      'Domestic crypto exchanges are not yet broadly licensed for retail staking; local banks restrict direct fiat-to-crypto rails without regulatory sandbox authorization.',
    taxSummary:
      'No personal income tax for Saudi individuals on investment gains; Zakat or corporate income tax applies to registered commercial entities.',
    keyStatutes: [
      'SAMA Standing Committee Warning on Virtual Currencies',
      'Anti-Money Laundering Law (Royal Decree M/20)',
      'Capital Market Law (CMA FinTech Lab)',
    ],
    complianceNotes:
      'Members should avoid unauthorized domestic fiat intermediaries and adhere strictly to SAMA cross-border transfer rules.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'tr',
    country: 'Turkey',
    isoCode: 'TR',
    region: 'Europe',
    regulator: 'Capital Markets Board (CMB / SPK) · MASAK',
    status: 'Licensed / Regulated',
    kycRequired: 'MASAK Identity Verification & Travel Rule',
    stakingRule:
      'Crypto Asset Service Providers operate under CMB licensing rules; crypto assets cannot be used directly for domestic goods/services payments.',
    taxSummary:
      'Transaction fees and custody levies apply to licensed providers; monitor evolving Turkish Revenue Administration rules for individual staking income.',
    keyStatutes: [
      'Law No. 7518 Amending Capital Markets Law No. 6362',
      'CBRT Regulation Prohibiting Crypto Payments (2021)',
      'MASAK AML Compliance Regulations',
    ],
    complianceNotes:
      'All transfers above TRY 15,000 require sender/beneficiary Travel Rule attribution.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'br',
    country: 'Brazil',
    isoCode: 'BR',
    region: 'Latin America',
    regulator: 'Banco Central do Brasil (BCB) · CVM · Receita Federal',
    status: 'Permitted',
    kycRequired: 'CPF/CNPJ Verification & BCB VASP Reporting',
    stakingRule:
      'Virtual asset custody and staking are legal under Brazil’s Legal Framework for Virtual Assets when providers segregate client funds and comply with BCB oversight.',
    taxSummary:
      'Monthly sales exceeding BRL 35,000 or foreign-platform gains are subject to progressive capital gains tax (15%–22.5%) reported via Receita Federal.',
    keyStatutes: [
      'Law No. 14.478/2022 (Marco Legal das Criptomoedas)',
      'Law No. 14.754/2023 (Foreign Virtual Assets Taxation)',
      'Normative Instruction RFB 1888/2019',
    ],
    complianceNotes:
      'Monthly reporting under IN 1888 applies when monthly off-exchange transactions exceed BRL 30,000.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'za',
    country: 'South Africa',
    isoCode: 'ZA',
    region: 'Africa',
    regulator: 'Financial Sector Conduct Authority (FSCA) · FIC · SARB',
    status: 'Licensed / Regulated',
    kycRequired: 'FICA KYC & Travel Rule Compliance',
    stakingRule:
      'Crypto assets are regulated as financial products under FAIS; CASPs offering staking or advisory services require an FSCA FSP license.',
    taxSummary:
      'SARS taxes staking rewards as gross income (revenue) or capital gains depending on holding intent and frequency.',
    keyStatutes: [
      'FAIS Act Declaration of Crypto Assets as Financial Products',
      'Financial Intelligence Centre Act (FICA)',
      'Income Tax Act (SARS Crypto Asset Rules)',
    ],
    complianceNotes:
      'Cross-border crypto transfers remain subject to South African Reserve Bank (SARB) Exchange Control Single Discretionary Allowance limits.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'ng',
    country: 'Nigeria',
    isoCode: 'NG',
    region: 'Africa',
    regulator: 'Securities and Exchange Commission (SEC Nigeria) · CBN',
    status: 'Licensed / Regulated',
    kycRequired: 'BVN/NIN KYC under SEC Accelerated Regulatory Incubation',
    stakingRule:
      'Digital asset offerings and staking services require registration under SEC Nigeria’s Virtual Asset Service Provider rules.',
    taxSummary:
      '10% Capital Gains Tax applies on disposal of digital assets under the Finance Act 2023.',
    keyStatutes: [
      'SEC Rules on Issuance, Offering & Custody of Digital Assets',
      'Finance Act 2023 (Capital Gains on Digital Assets)',
      'CBN Guidelines on Operations of Bank Accounts for VASPs',
    ],
    complianceNotes:
      'Only SEC-compliant banking and stablecoin settlement channels should be used for fiat conversion.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'kr',
    country: 'South Korea',
    isoCode: 'KR',
    region: 'Asia-Pacific',
    regulator: 'Financial Services Commission (FSC) · KoFIU',
    status: 'Licensed / Regulated',
    kycRequired: 'Real-Name Bank Account & VASP KYC',
    stakingRule:
      'Virtual Asset User Protection Act requires 80%+ cold storage, insurance reserves, and strict segregation; unregistered foreign platforms cannot target Korean residents.',
    taxSummary:
      'Virtual asset income taxation threshold (KRW 2.5M exemption, 22% rate) is governed by the National Assembly tax implementation schedule.',
    keyStatutes: [
      'Virtual Asset User Protection Act (2024)',
      'Act on Reporting and Using Specified Financial Transaction Information',
    ],
    complianceNotes:
      'Strict Travel Rule applies to transfers above KRW 1,000,000 between VASPs.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'ky',
    country: 'Cayman Islands',
    isoCode: 'KY',
    region: 'Offshore',
    regulator: 'Cayman Islands Monetary Authority (CIMA)',
    status: 'Permitted',
    kycRequired: 'VASP Act AML/KYC & Beneficial Ownership',
    stakingRule:
      'Virtual asset custody, staking, and issuance are permitted for CIMA-registered VASPs under the Virtual Asset (Service Providers) Act.',
    taxSummary:
      'Tax-neutral jurisdiction: 0% corporate, income, or capital gains tax on digital assets.',
    keyStatutes: [
      'Virtual Asset (Service Providers) Act (2024 Revision)',
      'Anti-Money Laundering Regulations (AMLRs)',
    ],
    complianceNotes:
      'Institutional entities must maintain Cayman AML compliance officers and annual audit filings.',
    lastReviewed: 'Dec 2026',
  },
  {
    id: 'vg',
    country: 'British Virgin Islands',
    isoCode: 'VG',
    region: 'Offshore',
    regulator: 'BVI Financial Services Commission (FSC)',
    status: 'Permitted',
    kycRequired: 'BVI VASP Act KYC & Fit-and-Proper Standards',
    stakingRule:
      'BVI entities may conduct digital asset treasury and staking operations with BVI FSC VASP registration where providing services to third parties.',
    taxSummary:
      '0% capital gains and 0% corporate income tax on offshore digital asset holdings.',
    keyStatutes: [
      'Virtual Assets Service Providers Act, 2022',
      'BVI Business Companies Act',
    ],
    complianceNotes:
      'Entities conducting third-party custody must maintain segregated wallets and appointed compliance officers.',
    lastReviewed: 'Dec 2026',
  },
];
