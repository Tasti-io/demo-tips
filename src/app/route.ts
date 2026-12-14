/**
 * Every tab has its own address, the same ones v1 used, so old links still land:
 * /policy, /distribution?site=lonsdale, /exceptions, /me?id=E204, /payroll. The root is
 * the week. vercel.json rewrites these paths to index.html; the page reads them here.
 */
import { useCallback, useEffect, useState } from "react";

export const TABS = ["week", "policy", "distribution", "exceptions", "me", "payroll"] as const;
export type Tab = (typeof TABS)[number];

export const TAB_LABEL: Readonly<Record<Tab, string>> = {
  week: "Week",
  policy: "Policy",
  distribution: "Distribution",
  exceptions: "Exceptions",
  me: "Me",
  payroll: "Payroll",
};

export interface Route {
  tab: Tab;
  params: URLSearchParams;
}

export const hrefFor = (tab: Tab, params: Record<string, string> = {}): string => {
  const q = new URLSearchParams(params).toString();
  return `${tab === "week" ? "/" : `/${tab}`}${q ? `?${q}` : ""}`;
};

export function parse(loc: Pick<Location, "pathname" | "search">): Route {
  const seg = loc.pathname.replace(/^\/+|\/+$/g, "").replace(/\.html$/, "");
  const tab = (TABS as readonly string[]).includes(seg) ? (seg as Tab) : "week";
  return { tab, params: new URLSearchParams(loc.search) };
}

export function useRoute() {
  const [route, setRoute] = useState<Route>(() => parse(window.location));

  useEffect(() => {
    const onPop = () => setRoute(parse(window.location));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  /** Go to a tab. `replace` for changes within a tab (another room, another person). */
  const go = useCallback((href: string, { replace = false }: { replace?: boolean } = {}) => {
    const url = new URL(href, window.location.href);
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
    setRoute(parse(url));
  }, []);

  return { route, go };
}
