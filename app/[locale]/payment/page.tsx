import { Suspense } from "react";

import ReceivePaymentForm from "@/app/components/simple/ReceivePaymentForm";

export default function PaymentPage() {
    return (
        <Suspense
            fallback={
                <main className="container py-10 text-lg">Loading…</main>
            }
        >
            <ReceivePaymentForm />
        </Suspense>
    );
}
