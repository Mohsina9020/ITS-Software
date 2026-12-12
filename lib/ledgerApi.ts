import type {
    CustomerLedgerSummary,
    CustomerLedgerTotals,
} from "@/lib/customerSummary";
import type { LedgerEntry } from "@/lib/ledgerStore";

/**
 * Authenticated client helpers for the persistent server ledger
 * (Firestore or local `.data` file).
 */

async function parseJson<T>(res: Response): Promise<T> {
    if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(text || `Ledger API failed (${res.status})`);
    }
    return res.json() as Promise<T>;
}

export async function apiReadPartyLedger(
    partyName: string
): Promise<LedgerEntry[]> {
    const res = await fetch(
        `/api/ledger?party=${encodeURIComponent(partyName)}`,
        { cache: "no-store" }
    );
    const data = await parseJson<{ entries: LedgerEntry[] }>(res);
    return data.entries || [];
}

/** All ledger rows (every customer) — used by Home and Customer lists. */
export async function apiReadAllLedger(): Promise<LedgerEntry[]> {
    const res = await fetch("/api/ledger", { cache: "no-store" });
    const data = await parseJson<{ entries: LedgerEntry[] }>(res);
    return data.entries || [];
}

/** One request: every customer's billed / paid / udhaar roll-up. */
export async function apiListCustomerSummaries(): Promise<{
    customers: CustomerLedgerSummary[];
    totals: CustomerLedgerTotals;
}> {
    const res = await fetch("/api/ledger?customers=1", { cache: "no-store" });
    const data = await parseJson<{
        customers: CustomerLedgerSummary[];
        totals: CustomerLedgerTotals;
    }>(res);
    return {
        customers: data.customers || [],
        totals: data.totals || {
            customerCount: 0,
            totalReceived: 0,
            totalUdhaar: 0,
        },
    };
}

export async function apiGetPreviousBalance(
    partyName: string,
    excludeInvoiceNumber?: string
): Promise<number> {
    const params = new URLSearchParams({
        party: partyName,
        previous: "1",
    });
    if (excludeInvoiceNumber) params.set("exclude", excludeInvoiceNumber);
    const res = await fetch(`/api/ledger?${params}`, { cache: "no-store" });
    const data = await parseJson<{ previousBalance: number }>(res);
    return Number(data.previousBalance) || 0;
}

export async function apiAddLedgerEntry(input: {
    partyName: string;
    direction: "in" | "out";
    amount: number;
    currency: string;
    date?: string;
    note?: string;
    invoiceNumber?: string;
    kind: "invoice" | "payment" | "adjustment";
}): Promise<LedgerEntry[]> {
    const res = await fetch("/api/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add", ...input }),
    });
    const data = await parseJson<{ entries: LedgerEntry[] }>(res);
    return data.entries || [];
}

export async function apiDeleteLedgerEntry(
    id: string,
    partyName?: string
): Promise<LedgerEntry[]> {
    const res = await fetch("/api/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id, partyName }),
    });
    const data = await parseJson<{ entries: LedgerEntry[] }>(res);
    return data.entries || [];
}

export async function apiSyncInvoiceToLedger(input: {
    partyName: string;
    invoiceNumber: string;
    totalAmount: number;
    paidAmount: number;
    currency: string;
    date?: string;
}): Promise<{
    previousBalance: number;
    remainingBalance: number;
    entries: LedgerEntry[];
}> {
    const res = await fetch("/api/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "syncInvoice", ...input }),
    });
    return parseJson(res);
}
