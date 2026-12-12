import { promises as fs } from "fs";
import path from "path";

import { getFirestoreDb, isFirebaseConfigured } from "@/lib/firebaseAdmin";
import { todayKarachi } from "@/lib/karachiDate";
import {
    balanceFromEntries,
    entryCreatedAtMs,
    partyKeyFromName,
    type LedgerEntry,
} from "@/lib/ledgerStore";
import type {
    CustomerLedgerSummary,
    CustomerLedgerTotals,
} from "@/lib/customerSummary";
import {
    isHiddenTestParty,
    withoutHiddenTestParties,
} from "@/lib/testParties";

export type { CustomerLedgerSummary, CustomerLedgerTotals };

/**
 * Server-side persistent ledger.
 *
 * Prefer Firebase Firestore when configured; otherwise a local JSON file under
 * `.data/` (gitignored) so installments survive restarts on a single machine.
 */

const FILE_PATH = path.join(process.cwd(), ".data", "its-ledger.json");

/** Drop `undefined` fields — Firestore rejects them even with some SDKs. */
function omitUndefined<T extends Record<string, unknown>>(
    data: T
): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
        if (value !== undefined) out[key] = value;
    }
    return out;
}

function ledgerDoc(
    entry: LedgerEntry | (Omit<LedgerEntry, "note" | "invoiceNumber"> & {
        note?: string;
        invoiceNumber?: string;
    })
): Record<string, unknown> {
    return omitUndefined({ ...entry });
}

type ClientSummary = {
    partyKey: string;
    partyName: string;
    totalInvoiced: number;
    totalPaid: number;
    runningBalance: number;
    currency: string;
    updatedAt: string;
};

type LedgerFile = {
    entries: LedgerEntry[];
    clients: Record<string, ClientSummary>;
};

function emptyFile(): LedgerFile {
    return { entries: [], clients: {} };
}

async function readFileStore(): Promise<LedgerFile> {
    try {
        const raw = await fs.readFile(FILE_PATH, "utf8");
        const parsed = JSON.parse(raw) as LedgerFile;
        return {
            entries: Array.isArray(parsed.entries) ? parsed.entries : [],
            clients:
                parsed.clients && typeof parsed.clients === "object"
                    ? parsed.clients
                    : {},
        };
    } catch {
        return emptyFile();
    }
}

async function writeFileStore(data: LedgerFile): Promise<void> {
    await fs.mkdir(path.dirname(FILE_PATH), { recursive: true });
    await fs.writeFile(FILE_PATH, JSON.stringify(data, null, 2), "utf8");
}

function summarise(
    partyKey: string,
    partyName: string,
    entries: LedgerEntry[]
): ClientSummary {
    const mine = entries.filter((e) => e.partyKey === partyKey);
    const totalInvoiced = mine
        .filter((e) => e.direction === "out")
        .reduce((s, e) => s + e.amount, 0);
    const totalPaid = mine
        .filter((e) => e.direction === "in")
        .reduce((s, e) => s + e.amount, 0);
    return {
        partyKey,
        partyName,
        totalInvoiced,
        totalPaid,
        runningBalance: balanceFromEntries(mine),
        currency: mine[0]?.currency || "PKR",
        updatedAt: new Date().toISOString(),
    };
}

export async function serverReadLedger(
    partyName?: string
): Promise<LedgerEntry[]> {
    if (partyName && isHiddenTestParty(partyName)) return [];

    const key = partyName ? partyKeyFromName(partyName) : "";
    const db = getFirestoreDb();

    let rows: LedgerEntry[] = [];
    if (db) {
        const snap = key
            ? await db.collection("ledger").where("partyKey", "==", key).get()
            : await db.collection("ledger").get();
        rows = snap.docs.map(
            (doc) => ({ id: doc.id, ...doc.data() }) as LedgerEntry
        );
    } else {
        const file = await readFileStore();
        rows = !key
            ? file.entries
            : file.entries.filter((e) => e.partyKey === key);
    }

    return withoutHiddenTestParties(rows).sort(
        (a, b) => entryCreatedAtMs(a) - entryCreatedAtMs(b)
    );
}

/** One-shot roll-up of every real customer from the ledger. */
export async function serverListCustomerSummaries(): Promise<{
    customers: CustomerLedgerSummary[];
    totals: CustomerLedgerTotals;
}> {
    const entries = await serverReadLedger();
    const byParty = new Map<string, LedgerEntry[]>();

    for (const entry of entries) {
        if (isHiddenTestParty(entry.partyName) || isHiddenTestParty(entry.partyKey)) {
            continue;
        }
        const list = byParty.get(entry.partyKey) || [];
        list.push(entry);
        byParty.set(entry.partyKey, list);
    }

    const customers: CustomerLedgerSummary[] = [];
    let totalReceived = 0;
    let totalUdhaar = 0;

    for (const [partyKey, list] of byParty) {
        const partyName =
            list.find((e) => e.partyName.trim())?.partyName.trim() || partyKey;

        const totalBilled = list
            .filter((e) => e.kind === "invoice")
            .reduce((s, e) => s + e.amount, 0);

        const payments = list.filter(
            (e) =>
                e.kind === "payment" ||
                (e.direction === "in" && e.kind !== "invoice")
        );
        const totalPaid = payments.reduce((s, e) => s + e.amount, 0);

        let lastPaymentDate: string | null = null;
        let lastPaymentMs = -1;
        for (const e of payments) {
            const ms = entryCreatedAtMs(e);
            if (ms >= lastPaymentMs) {
                lastPaymentMs = ms;
                lastPaymentDate = String(e.date || "").slice(0, 10) || null;
            }
        }

        const stillToPay = totalBilled - totalPaid;
        totalReceived += totalPaid;
        if (stillToPay > 0) totalUdhaar += stillToPay;

        customers.push({
            partyKey,
            partyName,
            totalBilled,
            totalPaid,
            stillToPay,
            lastPaymentDate,
        });
    }

    customers.sort((a, b) => b.stillToPay - a.stillToPay);

    return {
        customers,
        totals: {
            customerCount: customers.length,
            totalReceived,
            totalUdhaar,
        },
    };
}

export async function serverGetPreviousBalance(
    partyName: string,
    excludeInvoiceNumber?: string
): Promise<number> {
    const entries = await serverReadLedger(partyName);
    const filtered = excludeInvoiceNumber?.trim()
        ? entries.filter((e) => e.invoiceNumber !== excludeInvoiceNumber.trim())
        : entries;
    return balanceFromEntries(filtered);
}

export async function serverGetClientSummary(
    partyName: string
): Promise<ClientSummary | null> {
    const key = partyKeyFromName(partyName);
    if (!key) return null;

    const db = getFirestoreDb();
    if (db) {
        const doc = await db.collection("clients").doc(key).get();
        if (doc.exists) return doc.data() as ClientSummary;
        const entries = await serverReadLedger(partyName);
        return summarise(key, partyName.trim(), entries);
    }

    const file = await readFileStore();
    if (file.clients[key]) return file.clients[key];
    return summarise(
        key,
        partyName.trim(),
        file.entries.filter((e) => e.partyKey === key)
    );
}

export async function serverAddEntry(
    entry: Omit<LedgerEntry, "id" | "partyKey"> & { id?: string }
): Promise<LedgerEntry[]> {
    if (isHiddenTestParty(entry.partyName)) {
        return serverReadLedger(entry.partyName);
    }
    const partyKey = partyKeyFromName(entry.partyName);
    const note = entry.note?.trim() || undefined;
    const invoiceNumber = entry.invoiceNumber?.trim() || undefined;
    const full: LedgerEntry = {
        id: entry.id || crypto.randomUUID(),
        partyKey,
        partyName: entry.partyName.trim(),
        direction: entry.direction,
        amount: entry.amount,
        currency: entry.currency || "PKR",
        date: entry.date || todayKarachi(),
        createdAt: entry.createdAt || new Date().toISOString(),
        kind: entry.kind,
        ...(note ? { note } : {}),
        ...(invoiceNumber ? { invoiceNumber } : {}),
    };

    const db = getFirestoreDb();
    if (db) {
        await db.collection("ledger").doc(full.id).set(ledgerDoc(full));
        const all = await serverReadLedger(full.partyName);
        const summary = summarise(partyKey, full.partyName, all);
        await db
            .collection("clients")
            .doc(partyKey)
            .set(omitUndefined({ ...summary }), { merge: true });
        return all;
    }

    const file = await readFileStore();
    file.entries.push(full);
    file.clients[partyKey] = summarise(
        partyKey,
        full.partyName,
        file.entries.filter((e) => e.partyKey === partyKey)
    );
    await writeFileStore(file);
    return file.entries.filter((e) => e.partyKey === partyKey);
}

export async function serverDeleteEntry(
    id: string,
    partyName?: string
): Promise<LedgerEntry[]> {
    const db = getFirestoreDb();
    if (db) {
        const ref = db.collection("ledger").doc(id);
        const snap = await ref.get();
        const data = snap.data() as LedgerEntry | undefined;
        await ref.delete();
        if (data?.partyKey) {
            const all = await serverReadLedger(data.partyName);
            await db
                .collection("clients")
                .doc(data.partyKey)
                .set(
                    omitUndefined({
                        ...summarise(data.partyKey, data.partyName, all),
                    }),
                    { merge: true }
                );
            return all;
        }
        return partyName ? serverReadLedger(partyName) : serverReadLedger();
    }

    const file = await readFileStore();
    const removed = file.entries.find((e) => e.id === id);
    file.entries = file.entries.filter((e) => e.id !== id);
    if (removed) {
        file.clients[removed.partyKey] = summarise(
            removed.partyKey,
            removed.partyName,
            file.entries.filter((e) => e.partyKey === removed.partyKey)
        );
    }
    await writeFileStore(file);
    return partyName
        ? file.entries.filter(
              (e) => e.partyKey === partyKeyFromName(partyName)
          )
        : file.entries;
}

export async function serverSyncInvoice(params: {
    partyName: string;
    invoiceNumber: string;
    totalAmount: number;
    paidAmount: number;
    currency: string;
    date?: string;
}): Promise<{ entries: LedgerEntry[]; previousBalance: number; remainingBalance: number }> {
    const {
        partyName,
        invoiceNumber,
        totalAmount,
        paidAmount,
        currency,
        date = todayKarachi(),
    } = params;

    const key = partyKeyFromName(partyName);
    if (!key || !invoiceNumber.trim() || isHiddenTestParty(partyName)) {
        return { entries: [], previousBalance: 0, remainingBalance: 0 };
    }

    const previousBalance = await serverGetPreviousBalance(
        partyName,
        invoiceNumber
    );

    // Bill first, then Paid Now (+1ms) so chronology never swaps them.
    const billAt = Date.now();
    const billCreatedAt = new Date(billAt).toISOString();
    const paymentCreatedAt = new Date(billAt + 1).toISOString();

    const db = getFirestoreDb();
    if (db) {
        const existing = await db
            .collection("ledger")
            .where("partyKey", "==", key)
            .where("invoiceNumber", "==", invoiceNumber)
            .get();
        const batch = db.batch();
        // Idempotent: replace any prior rows for this bill number.
        existing.docs.forEach((doc) => batch.delete(doc.ref));

        if (totalAmount > 0) {
            const id = crypto.randomUUID();
            batch.set(
                db.collection("ledger").doc(id),
                ledgerDoc({
                    id,
                    partyKey: key,
                    partyName: partyName.trim(),
                    direction: "out",
                    amount: totalAmount,
                    currency,
                    date,
                    createdAt: billCreatedAt,
                    invoiceNumber,
                    note: `Invoice ${invoiceNumber}`,
                    kind: "invoice",
                })
            );
        }
        if (paidAmount > 0) {
            const id = crypto.randomUUID();
            batch.set(
                db.collection("ledger").doc(id),
                ledgerDoc({
                    id,
                    partyKey: key,
                    partyName: partyName.trim(),
                    direction: "in",
                    amount: paidAmount,
                    currency,
                    date,
                    createdAt: paymentCreatedAt,
                    invoiceNumber,
                    note: `Payment on ${invoiceNumber}`,
                    kind: "payment",
                })
            );
        }
        await batch.commit();

        const entries = await serverReadLedger(partyName);
        const summary = summarise(key, partyName.trim(), entries);
        await db
            .collection("clients")
            .doc(key)
            .set(omitUndefined({ ...summary }), { merge: true });
        return {
            entries,
            previousBalance,
            remainingBalance: previousBalance + totalAmount - paidAmount,
        };
    }

    const file = await readFileStore();
    file.entries = file.entries.filter(
        (e) =>
            !(
                e.partyKey === key &&
                e.invoiceNumber === invoiceNumber &&
                (e.kind === "invoice" || e.kind === "payment")
            )
    );
    if (totalAmount > 0) {
        file.entries.push({
            id: crypto.randomUUID(),
            partyKey: key,
            partyName: partyName.trim(),
            direction: "out",
            amount: totalAmount,
            currency,
            date,
            createdAt: billCreatedAt,
            invoiceNumber,
            note: `Invoice ${invoiceNumber}`,
            kind: "invoice",
        });
    }
    if (paidAmount > 0) {
        file.entries.push({
            id: crypto.randomUUID(),
            partyKey: key,
            partyName: partyName.trim(),
            direction: "in",
            amount: paidAmount,
            currency,
            date,
            createdAt: paymentCreatedAt,
            invoiceNumber,
            note: `Payment on ${invoiceNumber}`,
            kind: "payment",
        });
    }
    file.clients[key] = summarise(
        key,
        partyName.trim(),
        file.entries.filter((e) => e.partyKey === key)
    );
    await writeFileStore(file);

    return {
        entries: file.entries.filter((e) => e.partyKey === key),
        previousBalance,
        remainingBalance: previousBalance + totalAmount - paidAmount,
    };
}

export function ledgerBackend(): "firestore" | "local-file" {
    return isFirebaseConfigured() ? "firestore" : "local-file";
}
