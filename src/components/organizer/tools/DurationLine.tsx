"use client";

import { useEffect, useState } from "react";

function read(form: HTMLFormElement | null, name: string): string {
  const field = form?.elements.namedItem(name);
  return field instanceof HTMLInputElement ? field.value : "";
}

export function durationText(startDate: string, startTime: string, endDate: string, endTime: string): string {
  if (!startDate || !endDate) return "Set the start and end to see how long the event lasts";
  const start = new Date(startDate + "T" + (startTime || "00:00") + ":00");
  const end = new Date(endDate + "T" + (endTime || "00:00") + ":00");
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "Check the start and end dates";
  const minutes = Math.round((end.getTime() - start.getTime()) / 60000);
  if (minutes <= 0) return "The event must end after it starts";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(hours + (hours === 1 ? " hour" : " hours"));
  if (mins > 0) parts.push(mins + (mins === 1 ? " minute" : " minutes"));
  const days = calendarDaysBetween(startDate, endDate);
  const suffix = days === 1 ? " · ends next day" : days > 1 ? " · ends " + days + " days later" : "";
  return "Lasts " + parts.join(" ") + suffix;
}

export function durationIsError(text: string): boolean {
  return text === "The event must end after it starts" || text === "Check the start and end dates";
}

function calendarDaysBetween(startDate: string, endDate: string): number {
  const parse = (value: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : Number.NaN;
  };
  const start = parse(startDate);
  const end = parse(endDate);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.round((end - start) / 86_400_000);
}

export function DurationLine({
  startDate,
  startTime,
  endDate,
  endTime,
}: {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
}) {
  const [text, setText] = useState(() => durationText(startDate, startTime, endDate, endTime));

  useEffect(() => {
    const form = document.getElementById("ot-create");
    if (!(form instanceof HTMLFormElement)) return;
    const update = () => {
      setText(durationText(read(form, "startDate"), read(form, "startTime"), read(form, "endDate"), read(form, "endTime")));
    };
    update();
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    return () => {
      form.removeEventListener("input", update);
      form.removeEventListener("change", update);
    };
  }, [startDate, startTime, endDate, endTime]);

  const error = durationIsError(text);
  return <span className={error ? "og-duration-error" : "ot-ok"}>{text}</span>;
}
