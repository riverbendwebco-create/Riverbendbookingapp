"use client";
import type { SelectHTMLAttributes } from "react";
import { Select } from "./ui";

const COMMON: Record<string, string> = {
  "America/New_York": "Eastern",
  "America/Chicago": "Central",
  "America/Denver": "Mountain",
  "America/Phoenix": "Arizona",
  "America/Los_Angeles": "Pacific",
  "America/Anchorage": "Alaska",
  "Pacific/Honolulu": "Hawaii",
};

export function TimezoneSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const current = String(props.value ?? "");
  return (
    <Select label="Time zone" {...props}>
      {Object.entries(COMMON).map(([zone, name]) => <option key={zone} value={zone}>{name}</option>)}
      {current && !COMMON[current] && <option value={current}>{current.replace(/_/g, " ")}</option>}
    </Select>
  );
}
