export type SubscriptionTier = 'trial' | 'monthly' | 'yearly';
export type HandSide = 'right' | 'left';
export type CodeStatus = 'unused' | 'redeemed' | 'revoked';

export interface PalmLineOverlayPoint {
  x: number; // 0 to 100 percentage across image width
  y: number; // 0 to 100 percentage across image height
}

export interface PalmLineAnalysis {
  id: 'heart' | 'head' | 'life' | 'fate' | 'sun' | 'health';
  nameAr: string;
  clarity: string;
  depth: string;
  summary: string;
  detailedReading: string;
  points: PalmLineOverlayPoint[];
}

export interface PalmMountAnalysis {
  nameAr: string;
  prominence: string;
  meaning: string;
}

export interface PalmReadingResult {
  id: string;
  ownerId: string;
  label: string;
  handSide: HandSide;
  elementType: string;
  elementSummary: string;
  personalityHeadline: string;
  overallSummary: string;
  loveStyle: string;
  imageQualityNote: string;
  lines: PalmLineAnalysis[];
  mounts: PalmMountAnalysis[];
  specialMarks: string[];
  strengths: string[];
  careerPaths: string[];
  guidance: string[];
  createdAtMs: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  username: string;
  subscriptionTier: SubscriptionTier;
  subscriptionExpiresAtMs: number;
  activeCodeId: string;
  trialReadingsUsed: number;
  trialChatMessagesUsed: number;
  totalReadings: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LicenseCode {
  codeId: string;
  assignedUsername: string;
  planType: 'monthly' | 'yearly';
  durationDays: 30 | 365;
  status: CodeStatus;
  createdByUid: string;
  note: string;
  redeemedByUid: string;
  redeemedByEmail: string;
  redeemedAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestampMs: number;
}

export interface ComparisonResult {
  harmonyTitle: string;
  communicationStyle: string;
  emotionalBalance: string;
  sharedStrengths: string[];
  growthAdvice: string[];
  summary: string;
}

export const DEVELOPER_INFO = {
  name: 'المهندس خالد غية',
  phoneDisplay: '0935733942',
  telHref: 'tel:0935733942',
  whatsappNumber: '963935733942',
  adminEmail: 'khaledghya60@gmail.com',
  trialReadingsLimit: 1,
  trialChatLimit: 5,
} as const;
