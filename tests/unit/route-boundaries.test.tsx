import { readFileSync } from "node:fs";
import path from "node:path";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import AccountError from "@/app/account/error";
import AccountLoading from "@/app/account/loading";
import AdminError from "@/app/admin/error";
import AdminLoading from "@/app/admin/loading";
import CheckoutError from "@/app/c/[reference]/error";
import CheckoutLoading from "@/app/c/[reference]/loading";
import OrganizerError from "@/app/organizer/error";
import OrganizerLoading from "@/app/organizer/loading";

const ROOT = path.resolve(__dirname, "../..");

const LOADING = [
  {
    name: "checkout",
    file: "src/app/c/[reference]/loading.tsx",
    Component: CheckoutLoading,
    label: /loading checkout/i,
  },
  {
    name: "organiser",
    file: "src/app/organizer/loading.tsx",
    Component: OrganizerLoading,
    label: /aria-label="Loading"/,
  },
  {
    name: "admin",
    file: "src/app/admin/loading.tsx",
    Component: AdminLoading,
    label: /loading admin/i,
  },
  {
    name: "account",
    file: "src/app/account/loading.tsx",
    Component: AccountLoading,
    label: /loading account/i,
  },
] as const;

const ERRORS = [
  {
    name: "checkout",
    file: "src/app/c/[reference]/error.tsx",
    Component: CheckoutError,
    fallbackHref: "/",
  },
  {
    name: "organiser",
    file: "src/app/organizer/error.tsx",
    Component: OrganizerError,
    fallbackHref: "/",
  },
  {
    name: "admin",
    file: "src/app/admin/error.tsx",
    Component: AdminError,
    fallbackHref: "/",
  },
  {
    name: "account",
    file: "src/app/account/error.tsx",
    Component: AccountError,
    fallbackHref: "/",
  },
] as const;

const FAKE_LIVE_KEY = "FAKE_LIVE_KEY_999";
const FAKE_DB_SECRET = "FAKE_DB_SECRET_999";

const SECRET_ERROR = Object.assign(
  new Error(
    `duplicate key value violates unique constraint "orders_pkey" DETAIL: Key (paystack_secret)=(${FAKE_LIVE_KEY}) SQLSTATE 23505`,
  ),
  { digest: "digest-route-boundary-9f3a" },
);
SECRET_ERROR.stack = [
  "Error: duplicate key value violates unique constraint \"orders_pkey\"",
  "    at confirmPayment (/var/task/src/lib/payments/paystack.ts:88:11)",
  "    at processTicksAndRejections (node:internal/process/task_queues:95:5)",
  `PAYSTACK_SECRET=${FAKE_LIVE_KEY}`,
  `SUPABASE_SERVICE_ROLE_KEY=${FAKE_DB_SECRET}`,
].join("\n");

function sourceOf(relativePath: string): string {
  return readFileSync(path.join(ROOT, relativePath), "utf8");
}

function walk(node: ReactNode, visit: (element: ReactElement<{ children?: ReactNode; onClick?: () => void; href?: string }>) => void) {
  if (node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") {
    return;
  }
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
    return;
  }
  if (!isValidElement<{ children?: ReactNode; onClick?: () => void; href?: string }>(node)) {
    return;
  }
  visit(node);
  walk(node.props.children, visit);
}

function textOf(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function findRetry(tree: ReactNode): () => void {
  let handler: (() => void) | undefined;
  walk(tree, (element) => {
    if (element.type === "button" && /try again/i.test(textOf(element.props.children)) && element.props.onClick) {
      handler = element.props.onClick;
    }
  });
  if (!handler) {
    throw new Error("Try again button with onClick was not found");
  }
  return handler;
}

function leaked(markup: string): string[] {
  const needles = [
    SECRET_ERROR.message,
    SECRET_ERROR.stack ?? "",
    FAKE_LIVE_KEY,
    FAKE_DB_SECRET,
    "orders_pkey",
    "SQLSTATE 23505",
    "src/lib/payments/paystack.ts",
    "digest-route-boundary-9f3a",
  ];
  return needles.filter((needle) => needle.length > 0 && markup.includes(needle));
}

describe("route loading skeletons", () => {
  for (const route of LOADING) {
    it(`renders an accessible ${route.name} skeleton`, () => {
      const markup = renderToStaticMarkup(<route.Component />);
      expect(markup).toContain('role="status"');
      expect(markup).toContain('aria-live="polite"');
      expect(markup).toContain('aria-busy="true"');
      expect(markup).toMatch(route.label);
      expect(markup).toContain("skeleton");
      expect(markup).not.toMatch(/#[0-9a-fA-F]{3,8}/);
      expect(markup).not.toContain("!important");
    });

    it(`keeps the ${route.name} loading file as a Server Component`, () => {
      const source = sourceOf(route.file);
      expect(source).not.toMatch(/["']use client["']/);
      expect(source).toContain('role="status"');
      expect(source).toContain('aria-live="polite"');
      expect(source).toContain('aria-busy="true"');
    });
  }
});

describe("route error boundaries", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  for (const route of ERRORS) {
    it(`renders a calm ${route.name} recovery screen without leaking internals`, () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const markup = renderToStaticMarkup(<route.Component error={SECRET_ERROR} reset={() => undefined} />);
      expect(markup).toContain('role="alert"');
      expect(markup).toMatch(/try again/i);
      expect(markup).toMatch(/something went wrong|couldn't load|could not load/i);
      expect(markup).toContain(`href="${route.fallbackHref}"`);
      expect(leaked(markup)).toEqual([]);
      expect(markup).not.toMatch(/#[0-9a-fA-F]{3,8}/);
      expect(markup).not.toContain("!important");
    });

    it(`calls reset() when Try again is clicked on the ${route.name} boundary`, () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const reset = vi.fn();
      const tree = route.Component({ error: SECRET_ERROR, reset });
      findRetry(tree)();
      expect(reset).toHaveBeenCalledTimes(1);
    });

    it(`logs only safe ${route.name} error metadata`, () => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
      renderToStaticMarkup(<route.Component error={SECRET_ERROR} reset={() => undefined} />);
      expect(logged).toHaveBeenCalled();
      const payload = logged.mock.calls
        .flat()
        .map((value) => (typeof value === "string" ? value : JSON.stringify(value)))
        .join(" ");
      expect(payload).toContain("digest-route-boundary-9f3a");
      expect(payload).not.toContain(SECRET_ERROR.message);
      expect(payload).not.toContain("duplicate key value");
      expect(payload).not.toContain("orders_pkey");
      expect(payload).not.toContain("SQLSTATE 23505");
      expect(payload).not.toContain("src/lib/payments/paystack.ts");
      expect(payload).not.toContain("node:internal/process/task_queues");
      expect(payload).not.toContain(FAKE_LIVE_KEY);
      expect(payload).not.toContain(FAKE_DB_SECRET);
    });

    it(`marks the ${route.name} error file as a client recovery boundary`, () => {
      const source = sourceOf(route.file);
      expect(source).toMatch(/["']use client["']/);
      expect(source).toContain("reset");
      expect(source).toMatch(/error:\s*Error\s*&\s*\{\s*digest\?:\s*string\s*\}/);
      expect(source).not.toMatch(/error\.stack/);
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}/);
      expect(source).not.toContain("!important");
    });
  }
});
