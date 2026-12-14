"use client";

import { useActionState, useEffect } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";

import { IoInformationOutline } from "react-icons/io5";
import clsx from "clsx";
import { authenticate } from "@/actions/auth/login";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

export const LoginForm = () => {
  const [state, dispatch] = useActionState(authenticate, undefined);
  const params = useSearchParams();
  const t = useTranslations("auth");

  useEffect(() => {
    if (state === "Success") {
      window.location.replace(params.get("callbackUrl") ?? "/");
    }
  }, [state, params]);

  return (
    <form action={dispatch} className="flex flex-col">
      <label htmlFor="email">{t("email")}</label>
      <input
        className="px-5 py-2 border bg-muted rounded mb-5"
        id="email"
        type="email"
        name="email"
      />

      <label htmlFor="password">{t("password")}</label>
      <input
        className="px-5 py-2 border bg-muted rounded mb-5"
        id="password"
        type="password"
        name="password"
      />

      <div
        className="flex h-8 items-end space-x-1"
        aria-live="polite"
        aria-atomic="true"
      >
        {state === "Invalid credentials" && (
          <div className="flex flex-row mb-2">
            <IoInformationOutline className="h-5 w-5 text-danger" />
            <p className="text-sm text-danger">{t("invalidCredentials")}</p>
          </div>
        )}
      </div>

      <LoginButton />
      <div className="flex items-center my-5">
        <div className="flex-1 border-t border-border"></div>
        <div className="px-2 text-foreground">{t("or")}</div>
        <div className="flex-1 border-t border-border"></div>
      </div>

      <Link href="/auth/register" className="btn-secondary text-center">
        {t("register")}
      </Link>
    </form>
  );
};

function LoginButton() {
  const { pending } = useFormStatus();
  const t = useTranslations("auth");

  return (
    <button
      type="submit"
      className={clsx({
        "btn-primary": !pending,
        "btn-disabled": pending,
      })}
      disabled={pending}
    >
      {t("login")}
    </button>
  );
}
