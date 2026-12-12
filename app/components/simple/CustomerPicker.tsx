"use client";

import { useEffect, useMemo, useState } from "react";

import { readParties, saveParty, type SavedParty } from "@/lib/partyStore";
import { apiReadAllLedger } from "@/lib/ledgerApi";
import { isHiddenTestParty } from "@/lib/testParties";
import { cn } from "@/lib/utils";

export type CustomerChoice = {
    name: string;
    phone: string;
};

type CustomerPickerProps = {
    value: CustomerChoice | null;
    onChange: (customer: CustomerChoice) => void;
    className?: string;
};

/**
 * Search / select a customer from the local address book + ledger names.
 * "+ New Customer" only asks for name and phone.
 */
export default function CustomerPicker({
    value,
    onChange,
    className,
}: CustomerPickerProps) {
    const [parties, setParties] = useState<SavedParty[]>([]);
    const [ledgerNames, setLedgerNames] = useState<string[]>([]);
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [newName, setNewName] = useState("");
    const [newPhone, setNewPhone] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        (async () => {
            const [saved, entries] = await Promise.all([
                readParties("receiver"),
                apiReadAllLedger().catch(() => []),
            ]);
            if (!active) return;
            setParties(saved.filter((p) => !isHiddenTestParty(p.name)));
            const names = Array.from(
                new Set(
                    entries
                        .map((e) => e.partyName.trim())
                        .filter((n) => n.length > 0 && !isHiddenTestParty(n))
                )
            ).sort((a, b) => a.localeCompare(b));
            setLedgerNames(names);
        })();
        return () => {
            active = false;
        };
    }, []);

    const options = useMemo(() => {
        const map = new Map<string, CustomerChoice>();
        for (const p of parties) {
            map.set(p.name.trim().toLowerCase(), {
                name: p.name.trim(),
                phone: p.phone || "",
            });
        }
        for (const name of ledgerNames) {
            const key = name.toLowerCase();
            if (!map.has(key)) {
                map.set(key, { name, phone: "" });
            }
        }
        const list = Array.from(map.values());
        const q = query.trim().toLowerCase();
        if (!q) return list.sort((a, b) => a.name.localeCompare(b.name));
        return list
            .filter(
                (c) =>
                    c.name.toLowerCase().includes(q) ||
                    c.phone.toLowerCase().includes(q)
            )
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [parties, ledgerNames, query]);

    const saveNew = async () => {
        const name = newName.trim();
        if (name.length < 2) {
            setError("Enter a customer name (at least 2 letters).");
            return;
        }
        setSaving(true);
        setError("");
        try {
            const phone = newPhone.trim();
            await saveParty("receiver", {
                name,
                address: "N/A",
                zipCode: "00000",
                city: "Lahore",
                country: "Pakistan",
                email: "customer@example.com",
                phone: phone || "N/A",
                customInputs: [],
            });
            const refreshed = await readParties("receiver");
            setParties(refreshed);
            onChange({ name, phone });
            setShowNew(false);
            setNewName("");
            setNewPhone("");
            setQuery("");
            setOpen(false);
        } catch {
            setError("Could not save customer. Try again.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className={cn("space-y-3", className)}>
            <label className="block text-lg font-semibold text-foreground">
                Customer
            </label>

            <div className="relative">
                <input
                    type="text"
                    value={value && !open ? value.name : query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setOpen(true);
                    }}
                    onFocus={() => {
                        setOpen(true);
                        setQuery(value?.name || "");
                    }}
                    placeholder="Search customer…"
                    className="h-14 w-full rounded-xl border-2 border-border bg-background px-4 text-lg outline-none focus:border-primary"
                />
                {open && (
                    <div className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-border bg-card shadow-lg">
                        <button
                            type="button"
                            className="flex w-full items-center gap-2 border-b border-border px-4 py-3 text-start text-base font-semibold text-primary hover:bg-muted"
                            onClick={() => {
                                setShowNew(true);
                                setOpen(false);
                                setError("");
                            }}
                        >
                            + New Customer
                        </button>
                        {options.length === 0 ? (
                            <p className="px-4 py-3 text-sm text-muted-foreground">
                                No match. Add a new customer.
                            </p>
                        ) : (
                            options.map((c) => (
                                <button
                                    key={c.name}
                                    type="button"
                                    className="flex w-full flex-col px-4 py-3 text-start hover:bg-muted"
                                    onClick={() => {
                                        onChange(c);
                                        setQuery(c.name);
                                        setOpen(false);
                                    }}
                                >
                                    <span className="text-base font-medium">
                                        {c.name}
                                    </span>
                                    {c.phone ? (
                                        <span className="text-sm text-muted-foreground">
                                            {c.phone}
                                        </span>
                                    ) : null}
                                </button>
                            ))
                        )}
                    </div>
                )}
            </div>

            {value && !open ? (
                <p className="text-base text-muted-foreground">
                    Selected:{" "}
                    <span className="font-medium text-foreground">
                        {value.name}
                    </span>
                    {value.phone ? ` · ${value.phone}` : ""}
                </p>
            ) : null}

            {showNew && (
                <div className="space-y-3 rounded-xl border-2 border-primary/30 bg-muted/40 p-4">
                    <p className="text-lg font-semibold">New Customer</p>
                    <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="Name"
                        className="h-14 w-full rounded-xl border-2 border-border bg-background px-4 text-lg outline-none focus:border-primary"
                    />
                    <input
                        type="tel"
                        value={newPhone}
                        onChange={(e) => setNewPhone(e.target.value)}
                        placeholder="Phone"
                        className="h-14 w-full rounded-xl border-2 border-border bg-background px-4 text-lg outline-none focus:border-primary"
                    />
                    {error ? (
                        <p className="text-base text-destructive">{error}</p>
                    ) : null}
                    <div className="flex flex-wrap gap-3">
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => void saveNew()}
                            className="h-14 min-w-[10rem] rounded-xl bg-primary px-6 text-lg font-semibold text-primary-foreground disabled:opacity-60"
                        >
                            {saving ? "Saving…" : "Save Customer"}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setShowNew(false);
                                setError("");
                            }}
                            className="h-14 rounded-xl border-2 border-border px-6 text-lg font-medium"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
