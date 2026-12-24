import { createServerFn } from "@tanstack/react-start";
import type { Performer } from "./performers.server";

export type { Performer };

/** One performer's facts for their page (null: not on the list). */
export const getPerformer = createServerFn({ method: "GET" })
  .validator((slug: string) => {
    if (!/^[a-z0-9-]{2,80}$/.test(slug)) throw new Error("Bad slug");
    return slug;
  })
  .handler(async ({ data: slug }): Promise<Performer | null> => {
    const { performerBySlug } = await import("./performers.server");
    return performerBySlug(slug);
  });

/** Whether a video is theirs: their full name in its title, tags or performer list. */
export function isTheirs(
  name: string,
  v: { title: string; keywords: string[]; performers?: string[] },
): boolean {
  const n = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const text = ` ${[v.title, ...v.keywords, ...(v.performers ?? [])]
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")} `;
  return text.includes(` ${n} `);
}

/** "March 3, 2024" from "2024-03-03"; the year alone when that's all there is. */
export function longDate(d: string | null): string | null {
  if (!d || d === "?") return null;
  const t = new Date(`${d}T12:00:00Z`);
  if (Number.isNaN(t.getTime())) return d.slice(0, 4);
  return t.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export type PerformerLink = { slug: string; name: string; died: string | null };

/**
 * Lists for the performers directory: the most filmed, those who died (most recent first), or
 * everyone under one letter ("0" for names that start with a digit).
 */
export const listPerformers = createServerFn({ method: "GET" })
  .validator((which: string) => {
    if (!/^(top|memory|[a-z0])$/.test(which)) throw new Error("Bad list");
    return which;
  })
  .handler(async ({ data: which }): Promise<PerformerLink[]> => {
    const { allPerformers } = await import("./performers.server");
    const all = allPerformers();
    const link = (p: (typeof all)[number]): PerformerLink => ({
      slug: p.slug,
      name: p.name,
      died: p.died,
    });
    if (which === "top")
      return all
        .filter((p) => !p.died)
        .slice(0, 300)
        .map(link);
    if (which === "memory")
      return all
        .filter((p) => p.died)
        .sort((a, b) =>
          (b.died === "?" ? "" : b.died!).localeCompare(a.died === "?" ? "" : a.died!),
        )
        .map(link);
    return all
      .filter((p) => (which === "0" ? /^[0-9]/.test(p.slug) : p.slug.startsWith(which)))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(link);
  });
