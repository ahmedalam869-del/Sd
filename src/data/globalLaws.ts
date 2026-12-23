export type LawRegion =
  | 'All'
  | 'Asia'
  | 'Europe'
  | 'Americas'
  | 'Middle East'
  | 'Africa'
  | 'Oceania';

export type LawStatusColor = 'emerald' | 'sky' | 'rose';

export interface GlobalLawEntry {
  country: string;
  region: Exclude<LawRegion, 'All'>;
  regulator: string;
  status: string;
  color: LawStatusColor;
  summary: string;
}

export const LAW_REGIONS: { id: LawRegion; label: string }[] = [
  { id: 'All', label: 'All Regions' },
  { id: 'Asia', label: 'Asia' },
  { id: 'Europe', label: 'Europe' },
  { id: 'Americas', label: 'Americas' },
  { id: 'Middle East', label: 'Middle East' },
  { id: 'Africa', label: 'Africa' },
  { id: 'Oceania', label: 'Oceania' },
];

export const GLOBAL_LAWS: GlobalLawEntry[] = [
  {
    country: 'India',
    region: 'Asia',
    regulator: 'FIU-IND / CBDT',
    status: 'Regulated',
    color: 'sky',
    summary:
      'Crypto is legal to hold and trade with mandatory KYC/AML via FIU-IND registered exchanges; 30% tax on gains plus 1% TDS.',
  },
  {
    country: 'United States',
    region: 'Americas',
    regulator: 'SEC / CFTC / FinCEN',
    status: 'Regulated',
    color: 'sky',
    summary:
      'Dual federal oversight with strict AML/KYC, Money Transmitter licensing, and capital gains tax reporting.',
  },
  {
    country: 'European Union',
    region: 'Europe',
    regulator: 'ESMA / EBA (MiCA)',
    status: 'MiCA Framework',
    color: 'emerald',
    summary:
      'Harmonized Markets in Crypto-Assets (MiCA) regulation across all 27 EU member states for CASPs and stablecoins.',
  },
  {
    country: 'United Arab Emirates',
    region: 'Middle East',
    regulator: 'VARA / ADGM',
    status: 'Crypto Friendly',
    color: 'emerald',
    summary:
      'Clear licensing hubs in Dubai (VARA) and Abu Dhabi (ADGM) with 0% personal income tax on digital assets.',
  },
  {
    country: 'United Kingdom',
    region: 'Europe',
    regulator: 'FCA',
    status: 'Regulated',
    color: 'sky',
    summary:
      'Strict FCA AML registration and financial promotion rules for exchanges serving UK residents.',
  },
  {
    country: 'Singapore',
    region: 'Asia',
    regulator: 'MAS',
    status: 'Regulated',
    color: 'emerald',
    summary:
      'Licensed under the Payment Services Act with strong consumer protection and zero capital gains tax.',
  },
  {
    country: 'Japan',
    region: 'Asia',
    regulator: 'FSA',
    status: 'Regulated',
    color: 'emerald',
    summary:
      'One of the earliest regulated markets recognizing crypto as legal property with strict cold-wallet custody rules.',
  },
  {
    country: 'Switzerland',
    region: 'Europe',
    regulator: 'FINMA',
    status: 'Crypto Friendly',
    color: 'emerald',
    summary:
      'Home to Crypto Valley (Zug) with clear token classification and progressive blockchain banking laws.',
  },
  {
    country: 'Canada',
    region: 'Americas',
    regulator: 'CSA / FINTRAC',
    status: 'Regulated',
    color: 'sky',
    summary:
      'Crypto platforms must register as Money Services Businesses (MSBs) and comply with securities rules.',
  },
  {
    country: 'Australia',
    region: 'Oceania',
    regulator: 'AUSTRAC / ASIC',
    status: 'Regulated',
    color: 'sky',
    summary:
      'Exchanges must register with AUSTRAC for AML/CTF compliance; crypto gains are subject to CGT.',
  },
  {
    country: 'South Korea',
    region: 'Asia',
    regulator: 'FSC / FIU',
    status: 'Regulated',
    color: 'sky',
    summary:
      'Strict real-name bank account verification and Virtual Asset User Protection Act enforcement.',
  },
  {
    country: 'Brazil',
    region: 'Americas',
    regulator: 'Central Bank / CVM',
    status: 'Regulated',
    color: 'emerald',
    summary:
      'Comprehensive Crypto Framework law establishing licensing for Virtual Asset Service Providers (VASPs).',
  },
  {
    country: 'Nigeria',
    region: 'Africa',
    regulator: 'SEC Nigeria',
    status: 'Regulated',
    color: 'sky',
    summary:
      'Digital asset licensing guidelines for VASPs following the lifting of prior banking restrictions.',
  },
  {
    country: 'South Africa',
    region: 'Africa',
    regulator: 'FSCA',
    status: 'Regulated',
    color: 'emerald',
    summary:
      'Crypto assets are classified as financial products under FAIS with mandatory CASP licensing.',
  },
  {
    country: 'Hong Kong',
    region: 'Asia',
    regulator: 'SFC',
    status: 'Regulated',
    color: 'emerald',
    summary:
      'Mandatory licensing regime for Virtual Asset Trading Platforms (VATPs) with retail investor safeguards.',
  },
  {
    country: 'China',
    region: 'Asia',
    regulator: 'PBOC',
    status: 'Restricted',
    color: 'rose',
    summary:
      'Crypto trading and mining are prohibited on the mainland; digital yuan (e-CNY) is state-backed.',
  },
];

export interface GatewayChainRow {
  name: string;
  block: number;
  tps: number;
  fee: string;
  status: 'Optimal' | 'Active';
}

export const INITIAL_GATEWAY_CHAINS: GatewayChainRow[] = [
  { name: 'TRON (TRC20)', block: 68412900, tps: 142, fee: '$0.85', status: 'Optimal' },
  { name: 'BNB (BEP20)', block: 45198210, tps: 98, fee: '$0.18', status: 'Optimal' },
  { name: 'Ethereum (ERC20)', block: 21450322, tps: 16, fee: '$2.40', status: 'Active' },
  { name: 'Solana', block: 309884120, tps: 2450, fee: '$0.002', status: 'Optimal' },
  { name: 'Bitcoin', block: 876120, tps: 7, fee: '$1.95', status: 'Active' },
];
