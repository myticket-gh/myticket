"use client";

import { useState, type FormEvent } from "react";

import { submitFeedback } from "@/lib/account/actions";

import { AccountBar } from "./AccountShell";
import { ImageIcon } from "./icons";

const TOPICS = [
  { id: "idea", label: "Idea" },
  { id: "broke", label: "Something broke" },
  { id: "other", label: "Other" },
] as const;

type Topic = (typeof TOPICS)[number]["id"];

export function FeedbackScreen({ message, back, preview }: { message: string; back: string; preview: boolean }) {
  const [topic, setTopic] = useState<Topic>("idea");
  const [text, setText] = useState(message);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) {
      setError("Write a message first.");
      return;
    }
    if (preview) return;
    const saved = await submitFeedback({ topic, message: text });
    if (!saved.ok) {
      setError(saved.error === "empty" ? "Write a message first." : "We couldn't send that.");
      return;
    }
    setSent(true);
    setError("");
  }

  return (
    <>
      <AccountBar title="Send feedback" back={back} />
      <form id="ac-feedback-form" className="ac-wrap ac-split" onSubmit={(event) => void onSubmit(event)}>
        <div>
          <fieldset>
            <legend>What is it about?</legend>
            <div className="ac-topics" role="radiogroup" aria-label="What is it about?">
              {TOPICS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={topic === item.id}
                  className={topic === item.id ? "ac-topic is-on" : "ac-topic"}
                  onClick={() => setTopic(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </fieldset>
          <label htmlFor="ac-feedback">Your feedback</label>
          <textarea id="ac-feedback" value={text} rows={5} onChange={(event) => setText(event.target.value)} />
          <p className="ac-field-label">Screenshot (optional)</p>
          <button type="button" className="ac-file">
            <ImageIcon />
            Add a screenshot
          </button>
          <p className="ac-footnote">We read every message. We may reply by email.</p>
          {error ? <p className="ac-error">{error}</p> : null}
          {sent ? <p role="status">Sent.</p> : null}
        </div>
        <div className="ac-side">
          <button type="submit" className="ac-btn">
            Send
          </button>
        </div>
      </form>
      <div className="ac-dock">
        <button type="submit" form="ac-feedback-form" className="ac-btn">
          Send
        </button>
      </div>
    </>
  );
}
