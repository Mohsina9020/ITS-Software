/** Calendar date helpers in Asia/Karachi (Pakistan Standard Time). */

const KARACHI = "Asia/Karachi";

/** Today's date as `YYYY-MM-DD` in Asia/Karachi. */
export function todayKarachi(): string {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: KARACHI,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(new Date());
}

/** Display a `YYYY-MM-DD` (or Date) in a short English form. */
export function formatKarachiDate(value: string | Date): string {
    const iso =
        typeof value === "string"
            ? value.slice(0, 10)
            : todayFromDate(value);
    const [y, m, d] = iso.split("-").map(Number);
    if (!y || !m || !d) return String(value);
    const date = new Date(Date.UTC(y, m - 1, d, 12));
    return date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
    });
}

function todayFromDate(date: Date): string {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: KARACHI,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(date);
}

/** Next bill number like `BILL-20261212-1530`. */
export function nextBillNumber(): string {
    const day = todayKarachi().replace(/-/g, "");
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: KARACHI,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    }).formatToParts(now);
    const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
    const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
    const suffix = String(Math.floor(Math.random() * 90) + 10);
    return `BILL-${day}-${hour}${minute}${suffix}`;
}
