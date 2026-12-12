import { FORM_DEFAULT_VALUES } from "@/lib/variables";
import { nextBillNumber, todayKarachi } from "@/lib/karachiDate";
import type { InvoiceType } from "@/types";

export type SimpleBillItem = {
    name: string;
    quantity: number;
    unitPrice: number;
};

export type SimpleBillInput = {
    customerName: string;
    customerPhone?: string;
    items: SimpleBillItem[];
    paidNow: number;
    previousBalance: number;
    invoiceNumber?: string;
    invoiceDate?: string;
};

/**
 * Builds a full InvoiceType for the existing PDF pipeline, with ITS sender
 * fixed and Classic template (id 1). Customer only needs name (+ phone);
 * other receiver fields are filled with harmless placeholders so Zod passes.
 */
export function buildSimpleBill(input: SimpleBillInput): InvoiceType {
    const items = input.items
        .filter((row) => row.name.trim() && row.quantity > 0 && row.unitPrice > 0)
        .map((row) => {
            const quantity = Number(row.quantity) || 0;
            const unitPrice = Number(row.unitPrice) || 0;
            return {
                name: row.name.trim(),
                description: "",
                quantity,
                unitPrice,
                total: quantity * unitPrice,
            };
        });

    const subTotal = items.reduce((sum, row) => sum + row.total, 0);
    const previousBalance = Math.max(0, Number(input.previousBalance) || 0);
    const paidNow = Math.max(0, Number(input.paidNow) || 0);
    const remainingBalance = previousBalance + subTotal - paidNow;
    const dateIso = input.invoiceDate || todayKarachi();
    // Noon UTC keeps the calendar day stable after Zod coerce.
    const date = new Date(`${dateIso}T12:00:00.000Z`);

    const phone = (input.customerPhone || "").trim() || "N/A";

    return {
        sender: { ...FORM_DEFAULT_VALUES.sender },
        receiver: {
            name: input.customerName.trim(),
            address: "N/A",
            zipCode: "00000",
            city: "Lahore",
            country: "Pakistan",
            email: "customer@example.com",
            phone: phone.length >= 1 ? phone.slice(0, 50) : "N/A",
            customInputs: [],
        },
        details: {
            invoiceLogo: "",
            invoiceNumber: input.invoiceNumber || nextBillNumber(),
            invoiceDate: date as unknown as InvoiceType["details"]["invoiceDate"],
            dueDate: date as unknown as InvoiceType["details"]["dueDate"],
            items,
            currency: "PKR",
            language: "English",
            taxDetails: { amount: 0, amountType: "amount", taxID: "" },
            discountDetails: { amount: 0, amountType: "amount" },
            shippingDetails: { cost: 0, costType: "amount" },
            paymentInformation: {
                bankName: "Cash",
                accountName: "Ishaq Technical Solution",
                accountNumber: "N/A",
            },
            additionalNotes: "",
            paymentTerms: "Cash / Due on receipt",
            totalAmountInWords: "",
            subTotal,
            totalAmount: subTotal,
            previousBalance,
            paidAmount: paidNow,
            remainingBalance,
            pdfTemplate: 1,
            theme: {
                accentColor: "#0B1D35",
                fontId: "outfit",
                density: "comfortable",
            },
        },
    };
}
