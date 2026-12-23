import type { PNG } from "pngjs";

export type Rgba = { width: number; height: number; data: Buffer };

export function readPng(path: string): PNG;
export function writePng(path: string, png: PNG): void;
export function scaleToWidth(src: PNG, width: number): PNG;
export function composePair(approved: PNG, build: PNG): PNG;
export function meanAbsDiff(
  approved: PNG,
  build: PNG,
  mask?: {
    cssWidth: number;
    approvedTop: number;
    approvedBottom: number;
    buildTop: number;
    buildBottom: number;
  },
): number;
export function contentWindow(
  approved: Rgba,
  build: Rgba,
  mask: {
    cssWidth: number;
    approvedTop: number;
    approvedBottom: number;
    buildTop: number;
    buildBottom: number;
  },
): { scaled: Rgba; aTop: number; bTop: number; rows: number };
export function pageColor(png: Rgba, originY: number, rows: number): number[] | null;
export function primaryButtonColor(png: Rgba, originY: number, rows: number, cssWidth: number): number[] | null;
export function channelDelta(left: number[] | null, right: number[] | null): number[] | null;
export function paletteOver(delta: number[] | null, approved?: number[] | null, build?: number[] | null): boolean;
export function pageKind(color: number[] | null): "light" | "dark" | null;
