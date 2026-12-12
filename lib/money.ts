/** Simple PKR display for the shop-floor UI. */
export function formatPkr(amount: number): string {
    const n = Number.isFinite(amount) ? amount : 0;
    return `Rs ${n.toLocaleString("en-PK", {
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
    })}`;
}
