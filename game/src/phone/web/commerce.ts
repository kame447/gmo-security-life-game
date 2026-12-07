export interface WebPaymentOption {
  label: string;
  method: string;
  transferDetails?: readonly (readonly [string, string])[];
}

export interface WebOrderQuote {
  product: string;
  seller: string;
  priceYen: number;
  budgetYen: number;
  paymentMethod?: string;
  paymentOptions?: readonly WebPaymentOption[];
  transferDetails?: readonly (readonly [string, string])[];
  available: boolean;
  ordered?: boolean;
  message: string;
}

export type WebOrderResult = { ok: true; message: string } | { ok: false; message: string };

/** Game-owned purchase rules. The phone only presents and submits the current page's order. */
export interface WebCommercePort {
  quote(address: string): WebOrderQuote | null;
  purchase(address: string): WebOrderResult;
}
