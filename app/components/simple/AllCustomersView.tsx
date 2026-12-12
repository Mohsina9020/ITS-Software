"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import * as XLSX from "xlsx";

import { apiListCustomerSummaries } from "@/lib/ledgerApi";
import type { CustomerLedgerSummary } from "@/lib/customerSummary";
import { formatKarachiDate, todayKarachi } from "@/lib/karachiDate";
import { formatPkr } from "@/lib/money";
import { readParties } from "@/lib/partyStore";
import { isHiddenTestParty } from "@/lib/testParties";
import { cn } from "@/lib/utils";

type Row = CustomerLedgerSummary & { phone: string };

type SortKey =
    | "partyName"
    | "phone"
    | "totalBilled"
    | "totalPaid"
    | "stillToPay"
    | "lastPaymentDate";

type FilterMode = "all" | "udhaar" | "clear";

const COLUMNS: { key: SortKey; label: string }[] = [
    { key: "partyName", label: "Customer" },
    { key: "phone", label: "Phone" },
    { key: "totalBilled", label: "Total Billed" },
    { key: "totalPaid", label: "Total Paid" },
    { key: "stillToPay", label: "Still To Pay" },
    { key: "lastPaymentDate", label: "Last Payment" },
];

export default function AllCustomersView() {
    const router = useRouter();
    const [rows, setRows] = useState<Row[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<FilterMode>("all");
    const [sortKey, setSortKey] = useState<SortKey>("stillToPay");
    const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

    useEffect(() => {
        let active = true;
        (async () => {
            setLoading(true);
            setError("");
            try {
                const [{ customers }, parties] = await Promise.all([
                    apiListCustomerSummaries(),
                    readParties("receiver").catch(() => []),
                ]);
                if (!active) return;

                const phoneByName = new Map<string, string>();
                for (const p of parties) {
                    if (isHiddenTestParty(p.name)) continue;
                    phoneByName.set(
                        p.name.trim().toLowerCase(),
                        p.phone === "N/A" ? "" : p.phone || ""
                    );
                }

                setRows(
                    customers
                        .filter((c) => !isHiddenTestParty(c.partyName))
                        .map((c) => ({
                            ...c,
                            phone:
                                phoneByName.get(c.partyName.trim().toLowerCase()) ||
                                "",
                        }))
                );
            } catch {
                if (active) {
                    setRows([]);
                    setError("Could not load customers.");
                }
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => {
            active = false;
        };
    }, []);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        let list = rows;
        if (filter === "udhaar") list = list.filter((r) => r.stillToPay > 0);
        if (filter === "clear") list = list.filter((r) => r.stillToPay <= 0);
        if (q) {
            list = list.filter(
                (r) =>
                    r.partyName.toLowerCase().includes(q) ||
                    r.phone.toLowerCase().includes(q)
            );
        }

        const sorted = [...list].sort((a, b) => {
            const av = a[sortKey];
            const bv = b[sortKey];
            let cmp = 0;
            if (typeof av === "number" && typeof bv === "number") {
                cmp = av - bv;
            } else {
                cmp = String(av ?? "").localeCompare(String(bv ?? ""), undefined, {
                    sensitivity: "base",
                });
            }
            return sortDir === "asc" ? cmp : -cmp;
        });
        return sorted;
    }, [rows, query, filter, sortKey, sortDir]);

    const totals = useMemo(() => {
        // Summary boxes use full (unfiltered) customer set, matching "everyone".
        const customerCount = rows.length;
        const totalReceived = rows.reduce((s, r) => s + r.totalPaid, 0);
        const totalUdhaar = rows.reduce(
            (s, r) => s + (r.stillToPay > 0 ? r.stillToPay : 0),
            0
        );
        return { customerCount, totalReceived, totalUdhaar };
    }, [rows]);

    const toggleSort = (key: SortKey) => {
        if (sortKey === key) {
            setSortDir((d) => (d === "asc" ? "desc" : "asc"));
        } else {
            setSortKey(key);
            setSortDir(key === "partyName" || key === "phone" ? "asc" : "desc");
        }
    };

    const downloadExcel = () => {
        const sheetRows = filtered.map((r) => ({
            Customer: r.partyName,
            Phone: r.phone,
            "Total Billed": r.totalBilled,
            "Total Paid": r.totalPaid,
            "Still To Pay": r.stillToPay,
            "Last Payment": r.lastPaymentDate
                ? formatKarachiDate(r.lastPaymentDate)
                : "",
        }));
        const sheet = XLSX.utils.json_to_sheet(sheetRows);
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book, sheet, "Customers");
        XLSX.writeFile(book, `ITS-Customers-${todayKarachi()}.xlsx`);
    };

    return (
        <main className="container max-w-6xl py-8 md:py-10">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-3xl font-bold">All Customers</h1>
                    <p className="mt-1 text-lg text-muted-foreground">
                        Everyone&apos;s balance in one place.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={downloadExcel}
                        disabled={loading || filtered.length === 0}
                        className="h-12 rounded-xl bg-[#0B1D35] px-5 text-base font-semibold text-white disabled:opacity-50"
                    >
                        Download Excel
                    </button>
                    <Link
                        href="/"
                        className="inline-flex h-12 items-center rounded-xl border-2 border-border px-4 text-base font-medium hover:bg-muted"
                    >
                        Home
                    </Link>
                </div>
            </div>

            <div className="mb-6 grid gap-4 sm:grid-cols-3">
                <SummaryBox
                    label="Total Customers"
                    value={String(totals.customerCount)}
                />
                <SummaryBox
                    label="Total Received"
                    value={formatPkr(totals.totalReceived)}
                />
                <SummaryBox
                    label="Total Udhaar"
                    value={formatPkr(totals.totalUdhaar)}
                    emphasize
                />
            </div>

            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search name or phone…"
                    className="h-14 flex-1 rounded-xl border-2 border-border bg-background px-4 text-lg outline-none focus:border-primary"
                />
                <select
                    value={filter}
                    onChange={(e) => setFilter(e.target.value as FilterMode)}
                    className="h-14 rounded-xl border-2 border-border bg-background px-4 text-lg outline-none focus:border-primary"
                >
                    <option value="all">All</option>
                    <option value="udhaar">Udhaar wale</option>
                    <option value="clear">Clear</option>
                </select>
            </div>

            <section className="overflow-x-auto rounded-xl border-2 border-border">
                {loading ? (
                    <p className="p-5 text-lg text-muted-foreground">Loading…</p>
                ) : error ? (
                    <p className="p-5 text-lg text-destructive">{error}</p>
                ) : filtered.length === 0 ? (
                    <p className="p-5 text-lg text-muted-foreground">
                        No customers found.
                    </p>
                ) : (
                    <table className="w-full min-w-[56rem] border-collapse text-left text-base">
                        <thead className="bg-muted/70">
                            <tr>
                                {COLUMNS.map((col) => (
                                    <th
                                        key={col.key}
                                        className="cursor-pointer select-none border-b-2 border-border px-3 py-3 text-base font-bold"
                                        onClick={() => toggleSort(col.key)}
                                    >
                                        {col.label}
                                        {sortKey === col.key
                                            ? sortDir === "asc"
                                                ? " ↑"
                                                : " ↓"
                                            : ""}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map((row) => (
                                <tr
                                    key={row.partyKey}
                                    className="cursor-pointer border-b border-border hover:bg-muted/40"
                                    onClick={() =>
                                        router.push(
                                            `/customer?customer=${encodeURIComponent(row.partyName)}`
                                        )
                                    }
                                >
                                    <td className="px-3 py-3 font-medium">
                                        {row.partyName}
                                    </td>
                                    <td className="px-3 py-3">{row.phone || "—"}</td>
                                    <td className="px-3 py-3 tabular-nums">
                                        {formatPkr(row.totalBilled)}
                                    </td>
                                    <td className="px-3 py-3 tabular-nums">
                                        {formatPkr(row.totalPaid)}
                                    </td>
                                    <td
                                        className={cn(
                                            "px-3 py-3 font-semibold tabular-nums",
                                            row.stillToPay > 0
                                                ? "text-red-600 dark:text-red-400"
                                                : "text-emerald-600 dark:text-emerald-400"
                                        )}
                                    >
                                        {formatPkr(row.stillToPay)}
                                    </td>
                                    <td className="px-3 py-3">
                                        {row.lastPaymentDate
                                            ? formatKarachiDate(row.lastPaymentDate)
                                            : "—"}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </section>
        </main>
    );
}

function SummaryBox({
    label,
    value,
    emphasize,
}: {
    label: string;
    value: string;
    emphasize?: boolean;
}) {
    return (
        <div className="rounded-2xl border border-border bg-card p-5">
            <p className="text-base text-muted-foreground">{label}</p>
            <p
                className={cn(
                    "mt-2 text-3xl font-bold tabular-nums",
                    emphasize && "text-red-600 dark:text-red-400"
                )}
            >
                {value}
            </p>
        </div>
    );
}
