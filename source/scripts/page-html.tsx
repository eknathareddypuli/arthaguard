/** Runs only while building: the text of each page, so search engines and slow phones get it at once. */
import { renderToStaticMarkup } from "react-dom/server";
import { PAGES, ToolPage } from "@/components/pages/pages";
import { todayInIndia } from "@/lib/dates";

export const pages = PAGES.map((p) => ({ ...p, body: renderToStaticMarkup(<ToolPage slug={p.slug} today={todayInIndia()} />) }));
