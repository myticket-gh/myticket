export const APPEARANCE_KEY = "myticket-appearance";

export type Appearance = "system" | "light" | "dark";

export function isAppearance(value: string | null | undefined): value is Appearance {
  return value === "system" || value === "light" || value === "dark";
}

export function readAppearance(): Appearance {
  try {
    const stored = localStorage.getItem(APPEARANCE_KEY);
    if (isAppearance(stored)) return stored;
  } catch {
    return "system";
  }
  return "system";
}

export function applyAppearance(value: Appearance): void {
  try {
    localStorage.setItem(APPEARANCE_KEY, value);
  } catch {
    /* Storage can be blocked. The page still follows the choice. */
  }
  if (value === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", value);
}

/** Runs before paint so a saved Light or Dark choice does not flash the system theme. */
export const appearanceBootScript = `(function(){try{var v=localStorage.getItem(${JSON.stringify(APPEARANCE_KEY)});if(v==="light"||v==="dark"){document.documentElement.setAttribute("data-theme",v);}else{document.documentElement.removeAttribute("data-theme");}}catch(e){}})();`;
