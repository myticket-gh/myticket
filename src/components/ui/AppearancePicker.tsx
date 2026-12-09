"use client";

import { useEffect, useState } from "react";

import { applyAppearance, readAppearance, type Appearance } from "@/lib/ui/appearance";

import { SegmentedControl } from "./Choices";

const OPTIONS: { value: Appearance; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function AppearancePicker() {
  const [value, setValue] = useState<Appearance>("system");

  useEffect(() => {
    setValue(readAppearance());
  }, []);

  return (
    <SegmentedControl
      label="Appearance"
      name="appearance"
      value={value}
      options={OPTIONS}
      onChange={(next) => {
        const appearance = next === "light" || next === "dark" ? next : "system";
        setValue(appearance);
        applyAppearance(appearance);
      }}
    />
  );
}
