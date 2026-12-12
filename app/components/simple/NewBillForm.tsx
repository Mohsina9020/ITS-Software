"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import { Link } from "@/i18n/navigation";
import CustomerPicker, {
    type CustomerChoice,
} from "@/app/components/simple/CustomerPicker";
import { buildSimpleBill } from "@/lib/buildSimpleBill";
import {
    apiGetPreviousBalance,
    apiSyncInvoiceToLedger,
} from "@/lib/ledgerApi";
import { nextBillNumber, todayKarachi } from "@/lib/karachiDate";
import { formatPkr } from "@/lib/money";
import { GENERATE_PDF_API } from "@/lib/variables";
import { saveParty } from "@/lib/partyStore";

type Row = {
    id: string;
    name: string;
    quantity: string;
    unitPrice: string;
};

function emptyRow(): Row {
    return {
        id: crypto.randomUUID(),
        name: "",
        quantity: "1",
        unitPrice: "",
    };
}

export default function NewBillForm() {
    const search = useSearchParams();
    const presetName = search.get("customer") || "";

    const [customer, setCustomer] = useState<CustomerChoice | null>(
        presetName ? { name: presetName, phone: "" } : null
    );
    const [rows, setRows] = useState<Row[]>([emptyRow()]);
    const [paidNow, setPaidNow] = useState("0");
    const [oldBalance, setOldBalance] = useState(0);
    const [billNumber, setBillNumber] = useState(() => nextBillNumber());
    const [status, setStatus] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState<"pdf" | "save" | null>(null);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        if (!customer?.name) {
            setOldBalance(0);
            return;
        }
        let active = true;
        apiGetPreviousBalance(customer.name, billNumber)
            .then((bal) => {
                if (active) setOldBalance(bal);
            })
            .catch(() => {
                if (active) setOldBalance(0);
            });
        return () => {
            active = false;
        };
    }, [customer?.name, billNumber]);

    const itemsTotal = useMemo(() => {
        return rows.reduce((sum, row) => {
            const q = Number(row.quantity) || 0;
            const p = Number(row.unitPrice) || 0;
            return sum + q * p;
        }, 0);
    }, [rows]);

    const paid = Math.max(0, Number(paidNow) || 0);
    const stillToPay = oldBalance + itemsTotal - paid;

    const updateRow = (id: string, patch: Partial<Row>) => {
        setRows((prev) =>
            prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
        );
        setSaved(false);
    };

    const buildPayload = () => {
        if (!customer?.name) {
            throw new Error("Select a customer first.");
        }
        const items = rows
            .map((row) => ({
                name: row.name.trim(),
                quantity: Number(row.quantity) || 0,
                unitPrice: Number(row.unitPrice) || 0,
            }))
            .filter((r) => r.name && r.quantity > 0 && r.unitPrice > 0);

        if (items.length === 0) {
            throw new Error(
                "Add at least one item with name, how many, and price."
            );
        }

        return buildSimpleBill({
            customerName: customer.name,
            customerPhone: customer.phone,
            items,
            paidNow: paid,
            previousBalance: oldBalance,
            invoiceDate: todayKarachi(),
            invoiceNumber: billNumber,
        });
    };

    const rememberCustomer = async () => {
        if (!customer?.name) return;
        await saveParty("receiver", {
            name: customer.name,
            address: "N/A",
            zipCode: "00000",
            city: "Lahore",
            country: "Pakistan",
            email: "customer@example.com",
            phone: customer.phone || "N/A",
            customInputs: [],
        }).catch(() => undefined);
    };

    const onSave = async () => {
        if (busy) return;
        setError("");
        setStatus("");
        setBusy("save");
        try {
            const invoice = buildPayload();
            await rememberCustomer();
            // Idempotent by invoice number — re-Save replaces the same bill rows.
            await apiSyncInvoiceToLedger({
                partyName: invoice.receiver.name,
                invoiceNumber: invoice.details.invoiceNumber,
                totalAmount: Number(invoice.details.totalAmount) || 0,
                paidAmount: Number(invoice.details.paidAmount) || 0,
                currency: "PKR",
                date: todayKarachi(),
            });
            setSaved(true);
            setStatus(
                `Saved bill ${invoice.details.invoiceNumber}. Ledger updated.`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : "Save failed.");
        } finally {
            setBusy(null);
        }
    };

    const onMakePdf = async () => {
        if (busy) return;
        setError("");
        setStatus("");
        setBusy("pdf");
        try {
            const invoice = buildPayload();
            await rememberCustomer();

            const response = await fetch(`${GENERATE_PDF_API}?locale=en`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(invoice),
            });
            if (!response.ok) {
                const text = await response.text().catch(() => "");
                throw new Error(
                    text ||
                        `PDF failed (${response.status}). Check customer name and items.`
                );
            }
            const blob = await response.blob();

            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `${invoice.details.invoiceNumber}.pdf`;
            a.click();
            URL.revokeObjectURL(url);

            // PDF only — ledger is written by Save.
            setStatus(
                `PDF ban gaya (${invoice.details.invoiceNumber}). Ledger mein likhne ke liye Save dabayein.`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : "PDF failed.");
        } finally {
            setBusy(null);
        }
    };

    return (
        <main className="container max-w-3xl py-8 md:py-10">
            <div className="mb-6 flex items-center justify-between gap-3">
                <div>
                    <h1 className="text-3xl font-bold">New Bill</h1>
                    <p className="mt-1 text-lg text-muted-foreground">
                        Bill no. {billNumber}
                    </p>
                </div>
                <Link
                    href="/"
                    className="rounded-xl border-2 border-border px-4 py-3 text-base font-medium hover:bg-muted"
                >
                    Home
                </Link>
            </div>

            <div className="space-y-8">
                <CustomerPicker
                    value={customer}
                    onChange={(c) => {
                        setCustomer(c);
                        setSaved(false);
                    }}
                />

                <section className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-lg font-semibold">Items</h2>
                        <button
                            type="button"
                            onClick={() => {
                                setRows((prev) => [...prev, emptyRow()]);
                                setSaved(false);
                            }}
                            className="h-12 rounded-xl bg-muted px-5 text-base font-semibold hover:bg-muted/80"
                        >
                            + Add Item
                        </button>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-border">
                        <table className="w-full min-w-[36rem] text-left">
                            <thead className="bg-muted/60 text-base">
                                <tr>
                                    <th className="px-3 py-3 font-semibold">
                                        Item name
                                    </th>
                                    <th className="px-3 py-3 font-semibold">
                                        How many
                                    </th>
                                    <th className="px-3 py-3 font-semibold">
                                        Price
                                    </th>
                                    <th className="px-3 py-3 font-semibold">
                                        Total
                                    </th>
                                    <th className="px-3 py-3" />
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row) => {
                                    const line =
                                        (Number(row.quantity) || 0) *
                                        (Number(row.unitPrice) || 0);
                                    return (
                                        <tr
                                            key={row.id}
                                            className="border-t border-border"
                                        >
                                            <td className="px-3 py-2">
                                                <input
                                                    value={row.name}
                                                    onChange={(e) =>
                                                        updateRow(row.id, {
                                                            name: e.target.value,
                                                        })
                                                    }
                                                    placeholder="Item name"
                                                    className="h-12 w-full rounded-lg border border-border bg-background px-3 text-base"
                                                />
                                            </td>
                                            <td className="px-3 py-2">
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={row.quantity}
                                                    onChange={(e) =>
                                                        updateRow(row.id, {
                                                            quantity:
                                                                e.target.value,
                                                        })
                                                    }
                                                    className="h-12 w-24 rounded-lg border border-border bg-background px-3 text-base"
                                                />
                                            </td>
                                            <td className="px-3 py-2">
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={row.unitPrice}
                                                    onChange={(e) =>
                                                        updateRow(row.id, {
                                                            unitPrice:
                                                                e.target.value,
                                                        })
                                                    }
                                                    className="h-12 w-32 rounded-lg border border-border bg-background px-3 text-base"
                                                />
                                            </td>
                                            <td className="px-3 py-2 text-base font-medium tabular-nums">
                                                {formatPkr(line)}
                                            </td>
                                            <td className="px-3 py-2">
                                                {rows.length > 1 ? (
                                                    <button
                                                        type="button"
                                                        className="text-base text-destructive"
                                                        onClick={() => {
                                                            setRows((prev) =>
                                                                prev.filter(
                                                                    (r) =>
                                                                        r.id !==
                                                                        row.id
                                                                )
                                                            );
                                                            setSaved(false);
                                                        }}
                                                    >
                                                        Remove
                                                    </button>
                                                ) : null}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <p className="text-right text-xl font-bold tabular-nums">
                        Grand total: {formatPkr(itemsTotal)}
                    </p>
                </section>

                <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-3">
                    <div>
                        <p className="text-base text-muted-foreground">
                            Old Balance
                        </p>
                        <p className="mt-1 text-2xl font-bold tabular-nums">
                            {formatPkr(oldBalance)}
                        </p>
                    </div>
                    <div>
                        <label className="text-base font-semibold">
                            Paid Now
                        </label>
                        <input
                            type="number"
                            min={0}
                            value={paidNow}
                            onChange={(e) => {
                                setPaidNow(e.target.value);
                                setSaved(false);
                            }}
                            className="mt-2 h-14 w-full rounded-xl border-2 border-border bg-background px-4 text-xl outline-none focus:border-primary"
                        />
                    </div>
                    <div>
                        <p className="text-base text-muted-foreground">
                            Still To Pay
                        </p>
                        <p
                            className={`mt-1 text-2xl font-bold tabular-nums ${
                                stillToPay > 0
                                    ? "text-red-600 dark:text-red-400"
                                    : ""
                            }`}
                        >
                            {formatPkr(stillToPay)}
                        </p>
                    </div>
                </section>

                {error ? (
                    <p className="rounded-xl bg-destructive/10 px-4 py-3 text-base text-destructive">
                        {error}
                    </p>
                ) : null}
                {status ? (
                    <p className="rounded-xl bg-emerald-500/10 px-4 py-3 text-base text-emerald-700 dark:text-emerald-400">
                        {status}
                    </p>
                ) : null}

                <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void onMakePdf()}
                        className="h-16 flex-1 rounded-2xl bg-[#0B1D35] text-xl font-bold text-white disabled:opacity-60"
                    >
                        {busy === "pdf" ? "Making PDF…" : "Make Bill (PDF)"}
                    </button>
                    <button
                        type="button"
                        disabled={busy !== null || saved}
                        onClick={() => void onSave()}
                        className="h-16 flex-1 rounded-2xl border-2 border-[#0B1D35] text-xl font-bold text-[#0B1D35] disabled:opacity-60 dark:border-[#2EB7B8] dark:text-[#2EB7B8]"
                    >
                        {busy === "save"
                            ? "Saving…"
                            : saved
                              ? "Saved"
                              : "Save"}
                    </button>
                </div>

                <button
                    type="button"
                    className="text-base text-muted-foreground underline underline-offset-4 hover:text-foreground"
                    onClick={() => {
                        setBillNumber(nextBillNumber());
                        setRows([emptyRow()]);
                        setPaidNow("0");
                        setSaved(false);
                        setStatus("");
                        setError("");
                    }}
                >
                    Start new bill number
                </button>
            </div>
        </main>
    );
}
