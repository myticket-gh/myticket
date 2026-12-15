import { BackIcon } from "@/components/ticket/icons";

import type { ReceiptView } from "@/lib/tickets/my-tickets";

import { DownloadIcon } from "./icons";
import { PosterMark } from "./PosterMark";

export function ReceiptScreen({ view }: { view: ReceiptView }) {
  return (
    <div className="mtk-wrap mtk-wrap-receipt">
      <div className="mtk-bar">
        <a className="mtk-icon" href={view.backHref} aria-label="Back">
          <BackIcon size={20} />
        </a>
        <h1>Receipt</h1>
        <a className="mtk-icon" href={view.pdfHref} aria-label="Download PDF">
          <DownloadIcon />
        </a>
      </div>
      <div className="mtk-body mtk-receipt">
        <div className="mtk-receipt-layout">
          <div>
            <p className="mtk-note mtk-order">{view.orderLine}</p>
            <article className="mtk-sheet mtk-receipt-event">
              <PosterMark tone={view.poster} label="" size="thumb" />
              <span>
                <strong>{view.title}</strong>
                <span className="mtk-muted">{view.detail}</span>
              </span>
            </article>
            <article className="mtk-sheet">
              {view.lines.map((line) => (
                <p key={line.label} className={line.strong ? "mtk-prow mtk-prow-total" : "mtk-prow"}>
                  <span>{line.label}</span>
                  <span>{line.amount}</span>
                </p>
              ))}
            </article>
            <article className="mtk-sheet">
              {view.meta.map((row) => (
                <p key={row.label} className="mtk-prow">
                  <span>{row.label}</span>
                  <span>{row.value}</span>
                </p>
              ))}
            </article>
            <p className="mtk-note">{view.note}</p>
          </div>
          <aside className="mtk-receipt-side">
            <a className="mtk-btn mtk-btn-primary" href={view.pdfHref}>
              Download PDF
            </a>
          </aside>
        </div>
        <a className="mtk-btn mtk-btn-primary mtk-receipt-bar" href={view.pdfHref}>
          Download PDF
        </a>
      </div>
    </div>
  );
}
