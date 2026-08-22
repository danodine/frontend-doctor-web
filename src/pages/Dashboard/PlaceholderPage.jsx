import React from "react";
import { useTranslation } from "../../hooks/useTranslation";

export default function PlaceholderPage({ title, titleKey, description }) {
  const { t } = useTranslation();
  const c = t.common || {};
  const displayTitle = titleKey ? (c[titleKey] ?? titleKey) : title;
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-xl rounded-2xl bg-white/90 p-8 text-center shadow-xl">
        <h1 className="mb-2 text-2xl font-bold" style={{ color: "#1C1C1E" }}>
          {displayTitle}
        </h1>
      </div>
    </div>
  );
}
