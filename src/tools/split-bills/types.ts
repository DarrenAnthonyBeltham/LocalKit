export type CurrencyCode = 'USD' | 'IDR' | 'EUR' | 'GBP' | 'SGD' | 'JPY';

export type ExtraSplitMode = 'proportional' | 'equal';

export interface SplitParticipant {
  id: string;
  name: string;
}

export interface BillItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  assignedIds: string[];
}

export interface BillSession {
  id: string;
  title: string;
  date: string;
  currency: CurrencyCode;
  payerId: string;
  participants: SplitParticipant[];
  items: BillItem[];
  taxAmount: number;
  serviceAmount: number;
  tipAmount: number;
  discountAmount: number;
  scannedTotal: number | null;
  extraSplitMode: ExtraSplitMode;
}

export interface PersonSettlement {
  participant: SplitParticipant;
  itemsSubtotal: number;
  taxShare: number;
  serviceShare: number;
  tipShare: number;
  discountShare: number;
  netTotal: number;
  owesToPayer: number;
  itemCount: number;
}

export interface SettlementResult {
  settlements: PersonSettlement[];
  itemsTotal: number;
  extrasTotal: number;
  grandTotal: number;
  unassignedItemsCount: number;
  unassignedTotal: number;
  deltaFromScanned: number | null;
}

export interface ParsedReceiptData {
  title: string;
  currency: CurrencyCode;
  items: Array<{ name: string; quantity: number; price: number }>;
  subtotal: number | null;
  taxAmount: number;
  serviceAmount: number;
  tipAmount: number;
  discountAmount: number;
  total: number | null;
  rawText: string;
}
