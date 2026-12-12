import { Suspense } from "react";

import NewBillForm from "@/app/components/simple/NewBillForm";

export default function BillPage() {
    return (
        <Suspense
            fallback={
                <main className="container py-10 text-lg">Loading…</main>
            }
        >
            <NewBillForm />
        </Suspense>
    );
}
