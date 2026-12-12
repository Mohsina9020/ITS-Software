"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import { Link } from "@/i18n/navigation";
import CustomerPicker, {
    type CustomerChoice,
} from "@/app/components/simple/CustomerPicker";
import { apiReadPartyLedger } from "@/lib/ledgerApi";
import {
    balanceFromEntries,
    entryCreatedAtMs,
    type LedgerEntry,
} from "@/lib/ledgerStore";
import { formatKarachiDate } from "@/lib/karachiDate";
import { formatPkr } from "@/lib/money";

type Row = {
    id: string;
    date: string;
    type: "Bill" | "Payment" | "Other";
    amount: number;
    balance: number;
};

/**
 * Chronology: oldest → newest for running balance, then reverse for UI
 * (newest on top). Sort key is createdAt ms.
 */
function buildRunningRows(entries: LedgerEntry[]): Row[] {
    const chronological = [...entries].sort(
        (a, b) => entryCreatedAtMs(a) - entryCreatedAtMs(b)
    );
    let running = 0;
    const withBalance = chronological.map((e) => {
        running += e.direction === "out" ? e.amount : -e.amount;
        const type: Row["type"] =
            e.kind === "invoice"
                ? "Bill"
                : e.kind === "payment"
                  ? "Payment"
                  : "Other";
        return {
            id: e.id,
            date: String(e.date).slice(0, 10),
            type,
            amount: e.amount,
            balance: running,
        };
    });
    // Newest first for the Customer Account list.
    return withBalance.reverse();
}

export default function CustomerAccountView() {
    const search = useSearchParams();
    const presetName = search.get("customer") || "";

    const [customer, setCustomer] = useState<CustomerChoice | null>(
        presetName ? { name: presetName, phone: "" } : null
    );
    const [entries, setEntries] = useState<LedgerEntry[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!customer?.name) {
            setEntries([]);
            return;
        }
        let active = true;
        setLoading(true);
        setError("");
        apiReadPartyLedger(customer.name)
            .then((rows) => {
                if (active) setEntries(rows);
            })
            .catch(() => {
                if (active) {
                    setEntries([]);
                    setError("Could not load this account.");
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [customer?.name]);

    const rows = useMemo(() => buildRunningRows(entries), [entries]);
    const totalToPay = balanceFromEntries(entries);

    return (
        <main className="container max-w-3xl py-8 md:py-10">
            <div className="mb-6 flex items-center justify-between gap-3">
                <div>
                    <h1 className="text-3xl font-bold">Customer Account</h1>
                    <p className="mt-1 text-lg text-muted-foreground">
                        Balance and history for one customer.
                    </p>
                </div>
                <Link
                    href="/"
                    className="rounded-xl border-2 border-border px-4 py-3 text-base font-medium hover:bg-muted"
                >
                    Home
                </Link>
            </div>

            <div className="space-y-6">
                <CustomerPicker value={customer} onChange={setCustomer} />

                {customer ? (
                    <>
                        <div className="rounded-2xl border border-border bg-card p-6">
                            <p className="text-base text-muted-foreground">
                                Total To Pay
                            </p>
                            <p
                                className={`mt-2 text-4xl font-bold tabular-nums ${
                                    totalToPay > 0
                                        ? "text-red-600 dark:text-red-400"
                                        : ""
                                }`}
                            >
                                {formatPkr(totalToPay)}
                            </p>
                        </div>

                        <div className="flex flex-col gap-3 sm:flex-row">
                            <Link
                                href={`/bill?customer=${encodeURIComponent(customer.name)}`}
                                className="flex h-14 flex-1 items-center justify-center rounded-xl bg-[#0B1D35] text-lg font-bold text-white"
                            >
                                + New Bill
                            </Link>
                            <Link
                                href={`/payment?customer=${encodeURIComponent(customer.name)}`}
                                className="flex h-14 flex-1 items-center justify-center rounded-xl bg-[#E6B422] text-lg font-bold text-[#0B1D35]"
                            >
                                + Receive Payment
                            </Link>
                        </div>

                        <section className="overflow-x-auto rounded-xl border border-border">
                            {loading ? (
                                <p className="p-4 text-base text-muted-foreground">
                                    Loading…
                                </p>
                            ) : error ? (
                                <p className="p-4 text-base text-destructive">
                                    {error}
                                </p>
                            ) : rows.length === 0 ? (
                                <p className="p-4 text-base text-muted-foreground">
                                    No bills or payments yet.
                                </p>
                            ) : (
                                <table className="w-full min-w-[32rem] text-left text-base">
                                    <thead className="bg-muted/60">
                                        <tr>
                                            <th className="px-3 py-3 font-semibold">
                                                Date
                                            </th>
                                            <th className="px-3 py-3 font-semibold">
                                                Type
                                            </th>
                                            <th className="px-3 py-3 font-semibold">
                                                Amount
                                            </th>
                                            <th className="px-3 py-3 font-semibold">
                                                Balance
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {rows.map((row) => (
                                            <tr
                                                key={row.id}
                                                className="border-t border-border"
                                            >
                                                <td className="px-3 py-3">
                                                    {formatKarachiDate(row.date)}
                                                </td>
                                                <td className="px-3 py-3">
                                                    {row.type}
                                                </td>
                                                <td className="px-3 py-3 tabular-nums">
                                                    {formatPkr(row.amount)}
                                                </td>
                                                <td className="px-3 py-3 font-medium tabular-nums">
                                                    {formatPkr(row.balance)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </section>
                    </>
                ) : null}
            </div>
        </main>
    );
}
