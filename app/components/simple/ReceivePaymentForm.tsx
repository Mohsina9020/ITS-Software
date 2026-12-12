"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";

import { Link } from "@/i18n/navigation";
import CustomerPicker, {
    type CustomerChoice,
} from "@/app/components/simple/CustomerPicker";
import { apiAddLedgerEntry } from "@/lib/ledgerApi";
import { todayKarachi } from "@/lib/karachiDate";
import { formatPkr } from "@/lib/money";

export default function ReceivePaymentForm() {
    const search = useSearchParams();
    const presetName = search.get("customer") || "";

    const [customer, setCustomer] = useState<CustomerChoice | null>(
        presetName ? { name: presetName, phone: "" } : null
    );
    const [amount, setAmount] = useState("");
    const [date, setDate] = useState(todayKarachi());
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [status, setStatus] = useState("");

    const onSave = async () => {
        setError("");
        setStatus("");
        if (!customer?.name) {
            setError("Select a customer first.");
            return;
        }
        const value = Number(amount);
        if (!Number.isFinite(value) || value <= 0) {
            setError("Enter a payment amount greater than 0.");
            return;
        }
        setBusy(true);
        try {
            await apiAddLedgerEntry({
                partyName: customer.name,
                direction: "in",
                amount: value,
                currency: "PKR",
                date: date || todayKarachi(),
                note: note.trim() || undefined,
                kind: "payment",
            });
            setStatus(
                `Saved payment ${formatPkr(value)} from ${customer.name}.`
            );
            setAmount("");
            setNote("");
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Could not save payment."
            );
        } finally {
            setBusy(false);
        }
    };

    return (
        <main className="container max-w-2xl py-8 md:py-10">
            <div className="mb-6 flex items-center justify-between gap-3">
                <div>
                    <h1 className="text-3xl font-bold">Receive Payment</h1>
                    <p className="mt-1 text-lg text-muted-foreground">
                        Take money and update the account.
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

                <div>
                    <label className="block text-lg font-semibold">Amount</label>
                    <input
                        type="number"
                        min={0}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="0"
                        className="mt-2 h-14 w-full rounded-xl border-2 border-border bg-background px-4 text-xl outline-none focus:border-primary"
                    />
                </div>

                <div>
                    <label className="block text-lg font-semibold">Date</label>
                    <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="mt-2 h-14 w-full rounded-xl border-2 border-border bg-background px-4 text-lg outline-none focus:border-primary"
                    />
                </div>

                <div>
                    <label className="block text-lg font-semibold">
                        Note{" "}
                        <span className="font-normal text-muted-foreground">
                            (optional)
                        </span>
                    </label>
                    <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Cash / JazzCash / bank…"
                        className="mt-2 h-14 w-full rounded-xl border-2 border-border bg-background px-4 text-lg outline-none focus:border-primary"
                    />
                </div>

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

                <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onSave()}
                    className="h-16 w-full rounded-2xl bg-[#E6B422] text-xl font-bold text-[#0B1D35] disabled:opacity-60"
                >
                    {busy ? "Saving…" : "Save"}
                </button>
            </div>
        </main>
    );
}
