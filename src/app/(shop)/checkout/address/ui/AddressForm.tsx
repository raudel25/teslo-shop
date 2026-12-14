"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useForm } from "react-hook-form";
import clsx from "clsx";

import type { Address, Country } from "@/interfaces";
import { addressStore } from "@/store";
import { setAddress as setAddressAction } from "@/actions/address/setAddress";
import { deleteAddress } from "@/actions/address/deleteAddress";
import { useTranslations } from "next-intl";

type FormInputs = {
  firstName: string;
  lastName: string;
  address: string;
  address2?: string;
  postalCode: string;
  city: string;
  countryId: string;
  phone: string;
  rememberAddress: boolean;
};

interface Props {
  countries: Country[];
  userStoredAddress?: Partial<Address>;
}

export const AddressForm = ({ countries, userStoredAddress = {} }: Props) => {
  const router = useRouter();
  const t = useTranslations("address");
  const {
    handleSubmit,
    register,
    formState: { isValid },
    reset,
  } = useForm<FormInputs>({
    defaultValues: {
      ...(userStoredAddress as any),
      rememberAddress: false,
    },
  });

  useSession({
    required: true,
  });

  const { setAddress } = addressStore();
  const { address } = addressStore();

  useEffect(() => {
    if (address.firstName) {
      reset(address);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

  const onSubmit = async (data: FormInputs) => {
    setAddress(data);
    const { rememberAddress, ...restAddress } = data;

    if (rememberAddress) {
      await setAddressAction(restAddress);
    } else {
      await deleteAddress();
    }

    router.push("/checkout");
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="grid grid-cols-1 gap-2 sm:gap-5 sm:grid-cols-2"
    >
      <div className="flex flex-col mb-2">
        <span>{t("firstName")}</span>
        <input
          type="text"
          className="p-2 border rounded-md bg-muted"
          {...register("firstName", { required: true })}
        />
      </div>

      <div className="flex flex-col mb-2">
        <span>{t("lastName")}</span>
        <input
          type="text"
          className="p-2 border rounded-md bg-muted"
          {...register("lastName", { required: true })}
        />
      </div>

      <div className="flex flex-col mb-2">
        <span>{t("address")}</span>
        <input
          type="text"
          className="p-2 border rounded-md bg-muted"
          {...register("address", { required: true })}
        />
      </div>

      <div className="flex flex-col mb-2">
        <span>{t("address2")}</span>
        <input
          type="text"
          className="p-2 border rounded-md bg-muted"
          {...register("address2")}
        />
      </div>

      <div className="flex flex-col mb-2">
        <span>{t("postalCode")}</span>
        <input
          type="text"
          className="p-2 border rounded-md bg-muted"
          {...register("postalCode", { required: true })}
        />
      </div>

      <div className="flex flex-col mb-2">
        <span>{t("city")}</span>
        <input
          type="text"
          className="p-2 border rounded-md bg-muted"
          {...register("city", { required: true })}
        />
      </div>

      <div className="flex flex-col mb-2">
        <span>{t("country")}</span>
        <select
          className="p-2 border rounded-md bg-muted select"
          {...register("countryId", { required: true })}
        >
          <option value="">{t("select")}</option>
          {countries.map((country) => (
            <option key={country.id} value={country.id}>
              {country.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col mb-2">
        <span>{t("phone")}</span>
        <input
          type="text"
          className="p-2 border rounded-md bg-muted"
          {...register("phone", { required: true })}
        />
      </div>

      <div className="flex flex-col mb-2 sm:mt-1">
        <div className="inline-flex items-center mb-10 ">
          <label
            className="relative flex cursor-pointer items-center rounded-full p-3"
            htmlFor="checkbox"
          >
            <input
              type="checkbox"
              className="border-border before:content[''] peer relative h-5 w-5 cursor-pointer appearance-none rounded-md border transition-all before:absolute before:top-2/4 before:left-2/4 before:block before:h-12 before:w-12 before:-translate-y-2/4 before:-translate-x-2/4 before:rounded-full before:bg-muted-foreground before:opacity-0 before:transition-opacity checked:border-accent checked:bg-accent checked:before:bg-accent hover:before:opacity-10"
              id="checkbox"
              {...register("rememberAddress")}
            />
            <div className="pointer-events-none absolute top-2/4 left-2/4 -translate-y-2/4 -translate-x-2/4 text-white opacity-0 transition-opacity peer-checked:opacity-100">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-3.5 w-3.5"
                viewBox="0 0 20 20"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="1"
              >
                <path
                  fillRule="evenodd"
                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                  clipRule="evenodd"
                ></path>
              </svg>
            </div>
          </label>

          <span>{t("remember")}</span>
        </div>

        <button
          disabled={!isValid}
          type="submit"
          className={clsx({
            "btn-primary": isValid,
            "btn-disabled": !isValid,
          })}
        >
          {t("next")}
        </button>
      </div>
    </form>
  );
};
