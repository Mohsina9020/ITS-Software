"use client";

import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { signIn } from "next-auth/react";
import { useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";

import BaseButton from "@/app/components/reusables/BaseButton";
import { ITS_BRAND } from "@/lib/itsBrand";

/** End colour of the login gradient — used for html/body overscroll fill. */
const LOGIN_BG = "#03070d";

const inputClassName = [
    "h-12 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900",
    "placeholder:text-slate-500",
    "outline-none transition",
    "focus:border-[#2EB7B8] focus:ring-2 focus:ring-[#2EB7B8]/35",
    "dark:border-slate-600 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400",
    // Chrome / Safari autofill — keep typed text readable
    "[&:-webkit-autofill]:[-webkit-text-fill-color:#0f172a]",
    "[&:-webkit-autofill]:[box-shadow:inset_0_0_0_1000px_#ffffff]",
    "[&:-webkit-autofill]:[transition:background-color_9999s_ease-in-out_0s]",
    "dark:[&:-webkit-autofill]:[-webkit-text-fill-color:#f8fafc]",
    "dark:[&:-webkit-autofill]:[box-shadow:inset_0_0_0_1000px_#020617]",
].join(" ");

function useLoginPageBackground() {
    useEffect(() => {
        const html = document.documentElement;
        const body = document.body;
        const prevHtml = html.style.backgroundColor;
        const prevBody = body.style.backgroundColor;
        html.style.backgroundColor = LOGIN_BG;
        body.style.backgroundColor = LOGIN_BG;
        return () => {
            html.style.backgroundColor = prevHtml;
            body.style.backgroundColor = prevBody;
        };
    }, []);
}

function LoginForm() {
    useLoginPageBackground();

    const locale = useLocale();
    const searchParams = useSearchParams();
    const callbackUrl = useMemo(
        () => searchParams.get("callbackUrl") || `/${locale}`,
        [searchParams, locale]
    );

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    async function onSubmit(event: FormEvent) {
        event.preventDefault();
        setLoading(true);
        setError(null);

        const result = await signIn("credentials", {
            email,
            password,
            redirect: false,
            callbackUrl,
        });

        setLoading(false);

        if (result?.error) {
            setError("Invalid email or password.");
            return;
        }

        window.location.href = result?.url || callbackUrl;
    }

    return (
        <main
            className="fixed inset-0 z-40 flex min-h-dvh w-full items-center justify-center overflow-y-auto bg-[radial-gradient(ellipse_at_top,_#0B1D35_0%,_#06101c_55%,_#03070d_100%)] px-4 py-10"
            style={{ backgroundColor: LOGIN_BG }}
        >
            <div className="my-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-8 flex flex-col items-center text-center">
                    <Image
                        src={ITS_BRAND.logoPath}
                        alt={ITS_BRAND.name}
                        width={72}
                        height={72}
                        className="rounded-full object-contain ring-2 ring-[#2EB7B8]/40"
                        priority
                    />
                    <h1 className="mt-4 text-xl font-semibold text-slate-900 dark:text-slate-50">
                        {ITS_BRAND.name}
                    </h1>
                    <p className="mt-1 text-base text-slate-500 dark:text-slate-400">
                        Admin login — authorized access only
                    </p>
                </div>

                <form onSubmit={onSubmit} className="space-y-4">
                    <div>
                        <label
                            htmlFor="email"
                            className="mb-1.5 block text-base font-semibold text-slate-900 dark:text-slate-100"
                        >
                            Email
                        </label>
                        <input
                            id="email"
                            type="email"
                            autoComplete="username"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className={inputClassName}
                            placeholder="admin@ishaqtechnical.com"
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="password"
                            className="mb-1.5 block text-base font-semibold text-slate-900 dark:text-slate-100"
                        >
                            Password
                        </label>
                        <div className="relative">
                            <input
                                id="password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="current-password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className={`${inputClassName} pe-12`}
                                placeholder="••••••••"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                className="absolute end-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                                aria-label={
                                    showPassword
                                        ? "Hide password"
                                        : "Show password"
                                }
                            >
                                {showPassword ? (
                                    <EyeOff className="h-5 w-5" />
                                ) : (
                                    <Eye className="h-5 w-5" />
                                )}
                            </button>
                        </div>
                    </div>

                    {error && (
                        <p className="rounded-md bg-red-50 px-3 py-2 text-base text-red-700 dark:bg-red-950/50 dark:text-red-300">
                            {error}
                        </p>
                    )}

                    <BaseButton
                        type="submit"
                        disabled={loading}
                        className="h-12 w-full text-base"
                    >
                        {loading ? "Signing in…" : "Sign in"}
                    </BaseButton>
                </form>
            </div>
        </main>
    );
}

export default function LoginPage() {
    return (
        <Suspense
            fallback={
                <main
                    className="fixed inset-0 z-40 flex min-h-dvh items-center justify-center bg-[#03070d] text-white"
                    style={{ backgroundColor: LOGIN_BG }}
                >
                    Loading…
                </main>
            }
        >
            <LoginForm />
        </Suspense>
    );
}
