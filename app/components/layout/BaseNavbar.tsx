"use client";

import { signOut } from "next-auth/react";
import Image from "next/image";

import { Link } from "@/i18n/navigation";
import { ITS_BRAND } from "@/lib/itsBrand";
import { LogOut } from "lucide-react";

const BaseNavbar = () => {
    const logoSize = ITS_BRAND.logo.navbarPx;

    return (
        <header className="sticky top-0 z-50 border-b border-border bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
            <nav className="container flex h-16 items-center justify-between gap-4">
                <Link
                    href="/"
                    className="flex shrink-0 items-center gap-2.5"
                    aria-label="ITS Home"
                >
                    <Image
                        src={ITS_BRAND.logoPath}
                        alt="Ishaq Technical Solution logo"
                        width={logoSize}
                        height={logoSize}
                        priority
                        className="rounded-full object-contain shadow-sm ring-1 ring-border"
                        style={{ width: logoSize, height: logoSize }}
                    />
                    <span className="flex min-w-0 flex-col leading-tight">
                        <span className="text-lg font-semibold tracking-tight text-foreground">
                            {ITS_BRAND.shortName}
                        </span>
                        <span className="hidden truncate text-xs text-muted-foreground sm:block">
                            {ITS_BRAND.name}
                        </span>
                    </span>
                </Link>

                <div className="flex items-center gap-2">
                    <Link
                        href="/"
                        className="hidden rounded-lg px-3 py-2 text-base font-medium text-muted-foreground hover:bg-muted hover:text-foreground sm:inline"
                    >
                        Home
                    </Link>
                    <Link
                        href="/customers"
                        className="hidden rounded-lg px-3 py-2 text-base font-medium text-muted-foreground hover:bg-muted hover:text-foreground md:inline"
                    >
                        All Customers
                    </Link>
                    <button
                        type="button"
                        onClick={() =>
                            void signOut({ callbackUrl: "/en/login" })
                        }
                        className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-4 text-base font-medium hover:bg-muted"
                    >
                        <LogOut className="h-4 w-4" />
                        Sign out
                    </button>
                </div>
            </nav>
        </header>
    );
};

export default BaseNavbar;
