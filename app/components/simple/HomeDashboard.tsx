"use client";

import { useEffect, useState } from "react";
import { FilePlus2, Users, Banknote, ClipboardList } from "lucide-react";

import { Link } from "@/i18n/navigation";
import { apiReadAllLedger } from "@/lib/ledgerApi";
import { balanceFromEntries, type LedgerEntry } from "@/lib/ledgerStore";
import { todayKarachi } from "@/lib/karachiDate";
import { formatPkr } from "@/lib/money";
import { isHiddenTestParty } from "@/lib/testParties";

type TodayStats = {
    bills: number;
    payments: number;
    totalUdhaar: number;
};

function computeStats(entries: LedgerEntry[]): TodayStats {
    const visible = entries.filter(
        (e) => !isHiddenTestParty(e.partyName) && !isHiddenTestParty(e.partyKey)
    );
    const today = todayKarachi();
    const bills = visible.filter(
        (e) =>
            String(e.date || "").slice(0, 10) === today && e.kind === "invoice"
    ).length;
    const payments = visible.filter(
        (e) =>
            String(e.date || "").slice(0, 10) === today &&
            (e.kind === "payment" ||
                (e.direction === "in" && e.kind !== "invoice"))
    ).length;

    const byParty = new Map<string, LedgerEntry[]>();
    for (const e of visible) {
        const list = byParty.get(e.partyKey) || [];
        list.push(e);
        byParty.set(e.partyKey, list);
    }
    let totalUdhaar = 0;
    for (const list of byParty.values()) {
        const bal = balanceFromEntries(list);
        if (bal > 0) totalUdhaar += bal;
    }

    return { bills, payments, totalUdhaar };
}

const actions = [
    {
        href: "/bill",
        title: "New Bill",
        hint: "Make a bill and PDF",
        icon: FilePlus2,
        color: "bg-[#0B1D35] text-white hover:bg-[#0B1D35]/90",
    },
    {
        href: "/customer",
        title: "Customer Account",
        hint: "See balance and history",
        icon: Users,
        color: "bg-[#2EB7B8] text-white hover:bg-[#2EB7B8]/90",
    },
    {
        href: "/payment",
        title: "Receive Payment",
        hint: "Take money from customer",
        icon: Banknote,
        color: "bg-[#E6B422] text-[#0B1D35] hover:bg-[#E6B422]/90",
    },
    {
        href: "/customers",
        title: "All Customers",
        hint: "See everyone's balance",
        icon: ClipboardList,
        color: "bg-slate-800 text-white hover:bg-slate-800/90 dark:bg-slate-200 dark:text-slate-900",
    },
] as const;

export default function HomeDashboard() {
    const [stats, setStats] = useState<TodayStats>({
        bills: 0,
        payments: 0,
        totalUdhaar: 0,
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        apiReadAllLedger()
            .then((entries) => {
                if (!active) return;
                setStats(computeStats(entries));
            })
            .catch(() => {
                if (!active) return;
                setStats({ bills: 0, payments: 0, totalUdhaar: 0 });
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    return (
        <main className="container max-w-4xl py-8 md:py-12">
            <header className="mb-10">
                <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                    Home
                </h1>
                <p className="mt-2 text-lg text-muted-foreground">
                    Choose what you want to do.
                </p>
            </header>

            <div className="grid gap-4 sm:grid-cols-2">
                {actions.map((action) => {
                    const Icon = action.icon;
                    return (
                        <Link
                            key={action.href}
                            href={action.href}
                            className={`flex min-h-[9rem] flex-col items-start justify-between rounded-2xl p-6 shadow-sm transition ${action.color}`}
                        >
                            <Icon className="h-10 w-10 opacity-90" />
                            <div>
                                <p className="text-2xl font-bold leading-tight">
                                    {action.title}
                                </p>
                                <p className="mt-1 text-base opacity-90">
                                    {action.hint}
                                </p>
                            </div>
                        </Link>
                    );
                })}
            </div>

            <section className="mt-12 rounded-2xl border border-border bg-card p-6">
                <h2 className="text-xl font-semibold">Today</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                    {loading ? "Loading…" : "Quick numbers for today"}
                </p>
                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                    <Stat label="Today's Bills" value={String(stats.bills)} />
                    <Stat
                        label="Today's Payments"
                        value={String(stats.payments)}
                    />
                    <Stat
                        label="Total Udhaar"
                        value={formatPkr(stats.totalUdhaar)}
                        emphasize
                    />
                </div>
            </section>
        </main>
    );
}

function Stat({
    label,
    value,
    emphasize,
}: {
    label: string;
    value: string;
    emphasize?: boolean;
}) {
    return (
        <div className="rounded-xl bg-muted/50 p-4">
            <p className="text-base text-muted-foreground">{label}</p>
            <p
                className={`mt-2 text-2xl font-bold tabular-nums ${
                    emphasize ? "text-red-600 dark:text-red-400" : ""
                }`}
            >
                {value}
            </p>
        </div>
    );
}
