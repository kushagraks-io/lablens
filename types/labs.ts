export type Interval = {
  low?: number;
  high?: number;
  lowExclusive?: boolean;
  highExclusive?: boolean;
};
export type Measurement = {
  id: string;
  name: string;
  value: number | null;
  unit: string;
  date: string;
  range?: Interval;
  indicator?: string;
  qualifier?: string;
  page: number;
  raw: string;
  source?: {
    name: string;
    value: number | null;
    unit: string;
    range?: Interval;
    qualifier?: string;
  };
  confidence: number;
};
export type Report = {
  id: string;
  hash: string;
  name: string;
  lab: string;
  reportDate: string;
  testDate: string;
  patientId: string;
  importedAt: string;
  verifiedAt?: string;
  correctedAt?: string;
  demo: boolean;
  ocr: boolean;
  status: 'Awaiting review' | 'Verified' | 'Failed';
  warnings: string[];
  pages: string[];
  measurements: Measurement[];
  file?: Blob;
};
export type Preferences = {
  name: string;
  consent: boolean;
  drift: number;
  stable: number;
};
export const defaults: Preferences = {
  name: '',
  consent: false,
  drift: 20,
  stable: 3,
};
