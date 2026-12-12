import { Suspense } from "react";

import CustomerAccountView from "@/app/components/simple/CustomerAccountView";

export default function CustomerPage() {
    return (
        <Suspense
            fallback={
                <main className="container py-10 text-lg">Loading…</main>
            }
        >
            <CustomerAccountView />
        </Suspense>
    );
}
