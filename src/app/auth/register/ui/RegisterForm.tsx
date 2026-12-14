"use client";

import clsx from "clsx";
import Link from "next/link";
import { SubmitHandler, useForm } from "react-hook-form";
import { register as registerUser } from "@/actions/auth/register";

import { useState } from "react";
import { login } from "@/actions/auth/login";
import { useTranslations } from "next-intl";

type FormInputs = {
  name: string;
  email: string;
  password: string;
};

export const RegisterForm = () => {
  const [errorMessage, setErrorMessage] = useState("");
  const t = useTranslations("auth");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormInputs>();

  const onSubmit: SubmitHandler<FormInputs> = async (data) => {
    setErrorMessage("");
    const { name, email, password } = data;

    // Server action
    const resp = await registerUser(name, email, password);

    if (!resp.ok) {
      setErrorMessage(resp.message!);
      return;
    }

    await login(email.toLowerCase(), password);
    window.location.replace("/");
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col">
      <label htmlFor="name">{t("fullName")}</label>
      <input
        className={clsx("px-5 py-2 border bg-muted rounded mb-5", {
          "border-danger": errors.name,
        })}
        type="text"
        autoFocus
        id="name"
        {...register("name", { required: true })}
      />

      <label htmlFor="email">{t("email")}</label>
      <input
        className={clsx("px-5 py-2 border bg-muted rounded mb-5", {
          "border-danger": errors.email,
        })}
        type="email"
        id="email"
        {...register("email", { required: true, pattern: /^\S+@\S+$/i })}
      />

      <label htmlFor="password">{t("password")}</label>
      <input
        className={clsx("px-5 py-2 border bg-muted rounded mb-5", {
          "border-danger": errors.password,
        })}
        type="password"
        id="password"
        {...register("password", { required: true, minLength: 6 })}
      />

      <span className="text-danger">{errorMessage} </span>

      <button className="btn-primary">{t("register")}</button>

      {/* divisor l ine */}
      <div className="flex items-center my-5">
        <div className="flex-1 border-t border-border"></div>
        <div className="px-2 text-foreground">{t("or")}</div>
        <div className="flex-1 border-t border-border"></div>
      </div>

      <Link href="/auth/login" className="btn-secondary text-center">
        {t("login")}
      </Link>
    </form>
  );
};
