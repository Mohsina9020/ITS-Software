/** Shared customer roll-up shapes (safe for client + server). */

export type CustomerLedgerSummary = {
    partyKey: string;
    partyName: string;
    totalBilled: number;
    totalPaid: number;
    stillToPay: number;
    lastPaymentDate: string | null;
};

export type CustomerLedgerTotals = {
    customerCount: number;
    totalReceived: number;
    totalUdhaar: number;
};
