import type { PNG } from "pngjs";

export function readPng(path: string): PNG;
export function writePng(path: string, png: PNG): void;
export function scaleToWidth(src: PNG, width: number): PNG;
export function composePair(approved: PNG, build: PNG): PNG;
export function meanAbsDiff(approved: PNG, build: PNG): number;
