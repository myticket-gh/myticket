export type AppErrorCode =
  | "RATE_LIMITED"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "INVALID_CODE"
  | "FORBIDDEN"
  | "INTERNAL";

const USER_COPY: Record<AppErrorCode, string> = {
  RATE_LIMITED: "Too many tries. Wait a moment, then try again.",
  UNAUTHORIZED: "Please sign in to continue.",
  NOT_FOUND: "We couldn't find that page.",
  INVALID_CODE: "That code isn't right. Try again or send a new one.",
  FORBIDDEN: "You don't have access to do that.",
  INTERNAL: "Something went wrong. Try again in a moment.",
};

export function getUserMessage(code: AppErrorCode): string {
  return USER_COPY[code];
}

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;

  constructor(code: AppErrorCode, status: number, detail?: string) {
    super(detail ?? code);
    this.code = code;
    this.status = status;
    this.name = "AppError";
  }

  userMessage(): string {
    return getUserMessage(this.code);
  }
}