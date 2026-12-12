/**
 * Hidden test / probe customers that must never appear in the UI.
 *
 * "Firestore Probe" was created once during a live Firestore connectivity check
 * (shell POST to /api/ledger syncInvoice, invoice FS-001) — not by any
 * permanent app feature. Keep filtering it out so production lists stay clean.
 */

const HIDDEN_PARTY_KEYS = new Set([
    "firestore probe",
    "firestore-probe",
]);

export function isHiddenTestParty(
    partyNameOrKey: string | null | undefined
): boolean {
    const key = String(partyNameOrKey || "")
        .trim()
        .toLowerCase();
    if (!key) return false;
    if (HIDDEN_PARTY_KEYS.has(key)) return true;
    // Defensive: any name that clearly looks like the probe client.
    return key.includes("firestore probe");
}

export function withoutHiddenTestParties<
    T extends { partyName?: string; partyKey?: string; name?: string },
>(rows: T[]): T[] {
    return rows.filter((row) => {
        const label = row.partyName || row.partyKey || row.name || "";
        return !isHiddenTestParty(label);
    });
}
