import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

const redirect = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT ${url}`);
  }),
);

const upload = vi.hoisted(() => vi.fn(async () => ({ data: { path: "stored" }, error: null })));
const remove = vi.hoisted(() => vi.fn(async () => ({ data: [], error: null })));
const getPublicUrl = vi.hoisted(() =>
  vi.fn((path: string) => ({ data: { publicUrl: `https://cdn.example.test/event-posters/${path}` } })),
);
const storageFrom = vi.hoisted(() => vi.fn(() => ({ upload, getPublicUrl, remove })));
const updateSelect = vi.hoisted(() =>
  vi.fn(async (): Promise<{ data: { id: string }[] | null; error: { message: string } | null }> => ({
    data: [{ id: "event-1" }],
    error: null,
  })),
);
const updateEq = vi.hoisted(() => {
  const chain = {
    eq: vi.fn(() => chain),
    select: updateSelect,
  };
  return vi.fn(() => chain);
});
const update = vi.hoisted(() => vi.fn(() => ({ eq: updateEq })));
const maybeSingle = vi.hoisted(() =>
  vi.fn(async (): Promise<{ data: { id: string; organizer_id: string } | null; error: null }> => ({
    data: { id: "event-1", organizer_id: "org-1" },
    error: null,
  })),
);
const eventEq = vi.hoisted(() => vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle })), maybeSingle })));
const eventSelect = vi.hoisted(() => vi.fn(() => ({ eq: eventEq })));
const orgLimit = vi.hoisted(() => vi.fn(async () => ({ data: [{ id: "org-1", display_name: "Accra Collective" }], error: null })));
const from = vi.hoisted(() =>
  vi.fn((table: string) => {
    if (table === "organizers") return { select: () => ({ limit: orgLimit }) };
    if (table === "events") return { select: eventSelect, update };
    return { select: () => ({ limit: async () => ({ data: [], error: null }) }) };
  }),
);
const getUser = vi.hoisted(() => vi.fn(async () => ({ data: { user: { id: "user-1", email: "host@example.test" } } })));

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/headers", () => ({
  headers: async () => ({ get: () => null }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser },
    from,
    storage: { from: storageFrom },
  }),
  createServiceClient: () => ({
    storage: { from: storageFrom },
  }),
}));

import {
  handleOrganiserForm,
  inspectPosterUpload,
  posterStoragePath,
  postersBucketName,
} from "@/lib/organizer/actions";

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
const HTML = new TextEncoder().encode("<!doctype html><html><body>nope</body></html>");
const PDF = new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n");

function fileOf(bytes: Uint8Array, name: string, type: string): File {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy], name, { type });
}

afterEach(() => {
  redirect.mockClear();
  upload.mockClear();
  remove.mockClear();
  getPublicUrl.mockClear();
  storageFrom.mockClear();
  update.mockClear();
  updateEq.mockClear();
  updateSelect.mockClear();
  updateSelect.mockResolvedValue({ data: [{ id: "event-1" }], error: null });
  maybeSingle.mockClear();
  getUser.mockClear();
  vi.unstubAllEnvs();
});

describe("inspectPosterUpload", () => {
  it("accepts JPEG, PNG, and WebP files whose magic bytes match the MIME type", async () => {
    await expect(inspectPosterUpload(fileOf(JPEG, "poster.jpg", "image/jpeg"))).resolves.toMatchObject({
      ok: true,
      mime: "image/jpeg",
      ext: "jpg",
    });
    await expect(inspectPosterUpload(fileOf(PNG, "poster.png", "image/png"))).resolves.toMatchObject({
      ok: true,
      mime: "image/png",
      ext: "png",
    });
    await expect(inspectPosterUpload(fileOf(WEBP, "poster.webp", "image/webp"))).resolves.toMatchObject({
      ok: true,
      mime: "image/webp",
      ext: "webp",
    });
  });

  it("rejects a spoofed Content-Type when the file header is not an allowed image", async () => {
    await expect(inspectPosterUpload(fileOf(SVG, "poster.jpg", "image/jpeg"))).resolves.toMatchObject({ ok: false });
    await expect(inspectPosterUpload(fileOf(HTML, "poster.png", "image/png"))).resolves.toMatchObject({ ok: false });
    await expect(inspectPosterUpload(fileOf(PDF, "poster.webp", "image/webp"))).resolves.toMatchObject({ ok: false });
    await expect(inspectPosterUpload(fileOf(JPEG, "poster.svg", "image/svg+xml"))).resolves.toMatchObject({ ok: false });
    await expect(inspectPosterUpload(fileOf(PNG, "poster.jpg", "image/jpeg"))).resolves.toMatchObject({ ok: false });
  });

  it("rejects SVG, HTML, and PDF even when the declared type looks like an image", async () => {
    await expect(inspectPosterUpload(fileOf(SVG, "poster.svg", "image/svg+xml"))).resolves.toMatchObject({ ok: false });
    await expect(inspectPosterUpload(fileOf(HTML, "poster.html", "text/html"))).resolves.toMatchObject({ ok: false });
    await expect(inspectPosterUpload(fileOf(PDF, "poster.pdf", "application/pdf"))).resolves.toMatchObject({ ok: false });
  });

  it("accepts JPEG and PNG magic bytes when Safari leaves File.type empty", async () => {
    await expect(inspectPosterUpload(fileOf(JPEG, "poster.jpg", ""))).resolves.toMatchObject({
      ok: true,
      mime: "image/jpeg",
    });
    await expect(inspectPosterUpload(fileOf(PNG, "poster.png", "   "))).resolves.toMatchObject({
      ok: true,
      mime: "image/png",
    });
  });

  it("normalizes image/jpg to image/jpeg when the magic bytes are JPEG", async () => {
    await expect(inspectPosterUpload(fileOf(JPEG, "poster.jpg", "image/jpg"))).resolves.toMatchObject({
      ok: true,
      mime: "image/jpeg",
    });
  });

  it("rejects empty files and files over 5 MB", async () => {
    await expect(inspectPosterUpload(fileOf(new Uint8Array(), "empty.jpg", "image/jpeg"))).resolves.toMatchObject({
      ok: false,
      reason: "empty",
    });
    const huge = new Uint8Array(5_000_001);
    huge.set(JPEG, 0);
    await expect(inspectPosterUpload(fileOf(huge, "huge.jpg", "image/jpeg"))).resolves.toMatchObject({
      ok: false,
      reason: "size",
    });
  });
});

describe("posterStoragePath", () => {
  it("builds a randomised organiser and event path with no user filename", () => {
    const path = posterStoragePath("org-1", "event-1", "jpg");
    expect(path.startsWith("org-1/event-1/")).toBe(true);
    expect(path.endsWith(".jpg")).toBe(true);
    expect(path).not.toContain("..");
    expect(path).not.toContain("passwd");
    expect(path).not.toContain("\\");
    const again = posterStoragePath("org-1", "event-1", "jpg");
    expect(again).not.toBe(path);
  });

  it("strips traversal from organiser and event identifiers", () => {
    const path = posterStoragePath("../org", "event/../../x", "png");
    expect(path).not.toContain("..");
    expect(path.includes("/")).toBe(true);
    expect(path.endsWith(".png")).toBe(true);
  });
});

describe("postersBucketName", () => {
  it("defaults to event-posters and honours MYTICKET_POSTERS_BUCKET", () => {
    expect(postersBucketName()).toBe("event-posters");
    vi.stubEnv("MYTICKET_POSTERS_BUCKET", "staging-posters");
    expect(postersBucketName()).toBe("staging-posters");
  });
});

describe("handleOrganiserForm poster", () => {
  it("keeps the local preview fallback after a valid poster is checked", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("APP_ENV", "local");
    const form = new FormData();
    form.set("action", "poster");
    form.set("eventId", "event-1");
    form.set("poster", fileOf(JPEG, "poster.jpg", "image/jpeg"));
    await expect(handleOrganiserForm(form)).rejects.toThrow("REDIRECT /organizer/events/event-1?notice=poster-stub");
    expect(upload).not.toHaveBeenCalled();
  });

  it("rejects an empty local poster with the type notice", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("APP_ENV", "local");
    const form = new FormData();
    form.set("action", "poster");
    form.set("eventId", "event-1");
    form.set("poster", fileOf(new Uint8Array(), "empty.jpg", "image/jpeg"));
    await expect(handleOrganiserForm(form)).rejects.toThrow("REDIRECT /organizer/events/event-1?notice=poster-type");
  });

  it("uploads a validated poster for the owning organiser and stores the public URL", async () => {
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    const form = new FormData();
    form.set("action", "poster");
    form.set("eventId", "event-1");
    form.set("poster", fileOf(PNG, "../../secret.png", "image/png"));
    await expect(handleOrganiserForm(form)).rejects.toThrow("REDIRECT /organizer/events/event-1?notice=saved");
    expect(storageFrom).toHaveBeenCalledWith("event-posters");
    expect(upload).toHaveBeenCalledTimes(1);
    const uploadedPath = String((upload.mock.calls.at(0) as [string] | undefined)?.[0] ?? "");
    expect(uploadedPath.startsWith("org-1/event-1/")).toBe(true);
    expect(uploadedPath.endsWith(".png")).toBe(true);
    expect(uploadedPath).not.toContain("..");
    expect(uploadedPath).not.toContain("secret");
    expect(update).toHaveBeenCalledWith({ poster_url: `https://cdn.example.test/event-posters/${uploadedPath}` });
    expect(updateSelect).toHaveBeenCalledWith("id");
    expect(remove).not.toHaveBeenCalled();
  });

  it("removes the uploaded object when the poster URL update writes no row", async () => {
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    updateSelect.mockResolvedValueOnce({ data: [], error: null });
    const form = new FormData();
    form.set("action", "poster");
    form.set("eventId", "event-1");
    form.set("poster", fileOf(JPEG, "poster.jpg", "image/jpeg"));
    await expect(handleOrganiserForm(form)).rejects.toThrow("REDIRECT /organizer/events/event-1?notice=poster-store");
    expect(upload).toHaveBeenCalledTimes(1);
    const uploadedPath = String((upload.mock.calls.at(0) as [string] | undefined)?.[0] ?? "");
    expect(remove).toHaveBeenCalledWith([uploadedPath]);
  });

  it("does not upload when the signed-in organiser does not own the event", async () => {
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    const form = new FormData();
    form.set("action", "poster");
    form.set("eventId", "event-other");
    form.set("poster", fileOf(JPEG, "poster.jpg", "image/jpeg"));
    await expect(handleOrganiserForm(form)).rejects.toThrow(/REDIRECT \/organizer\/events\/event-other\?notice=/);
    expect(upload).not.toHaveBeenCalled();
  });
});

describe("poster storage migration and notice styling", () => {
  it("creates a public event-posters bucket with size and MIME limits", () => {
    const sql = readFileSync("supabase/migrations/20261222040000_event_posters_bucket.sql", "utf8");
    expect(sql).toContain("event-posters");
    expect(sql).toContain("5242880");
    expect(sql).toContain("image/jpeg");
    expect(sql).toContain("image/png");
    expect(sql).toContain("image/webp");
    expect(sql).toContain("ON CONFLICT (id) DO UPDATE");
    expect(sql).toContain("bucket_id = 'event-posters'");
  });

  it("styles poster-store as an error notice", () => {
    const chrome = readFileSync("src/components/organizer/Chrome.tsx", "utf8");
    expect(chrome).toMatch(/bad = .*poster-store/);
  });
});
