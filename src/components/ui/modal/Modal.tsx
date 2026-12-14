import React from "react";
import { AiOutlineCheckCircle, AiOutlineCloseCircle } from "react-icons/ai";
import { useTranslations } from "next-intl";

interface Props {
  isOpen: boolean;
  type: "success" | "error";
  message: string;
  onClose: () => void;
}

export const Modal = ({ isOpen, type, message, onClose }: Props) => {
  const t = useTranslations("common");

  if (!isOpen) return null;

  const modalColor =
    type === "success"
      ? "text-success"
      : type === "error"
      ? "text-danger"
      : "";

  const Icon = type === "success" ? AiOutlineCheckCircle : AiOutlineCloseCircle;

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50 z-50">
      <div className="bg-surface rounded-lg p-6 w-full max-w-lg shadow-2xl">
        <div className="flex flex-col items-center space-y-4">
          <Icon className={`w-16 h-16 ${modalColor}`} />
          <h2 className={`text-2xl font-semibold ${modalColor}`}>
            {type === "success" ? t("success") : t("error")}
          </h2>
          <p className="text-muted-foreground text-center">{message}</p>
          <button
            className="mt-4 bg-accent hover:bg-accent-hover text-white py-2 px-6 rounded-full transition duration-300"
            onClick={onClose}
          >
            {t("close")}
          </button>
        </div>
      </div>
    </div>
  );
};
