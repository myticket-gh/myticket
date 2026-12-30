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
  const nextDay = endDate > startDate;
  return "Lasts " + parts.join(" ") + (nextDay ? " · ends next day" : "");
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

  return <span className="ot-ok">{text}</span>;
}
