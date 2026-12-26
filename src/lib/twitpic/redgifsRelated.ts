import { useEffect, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchRedgifsRelated, type Gif } from "./seo";

/**
 * GIFs or photos like one, by the tags they share: the page's first list (for search engines) until
 * the tag matches arrive, then 12 at a time with Load more.
 */
export function useRelatedRedgifs(id: string, kind: "g" | "i", first: Gif[]) {
  const q = useInfiniteQuery({
    queryKey: ["redgifs-related", kind, id],
    queryFn: ({ pageParam }) => fetchRedgifsRelated(id, kind, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, all) => (last.more && all.length < 10 ? all.length + 1 : undefined),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const seen = new Set<string>([id]);
  const found = (q.data?.pages ?? [])
    .flatMap((pg) => pg.gifs)
    .filter((g) => !seen.has(g.id) && !!seen.add(g.id));
  const list = found.length ? found : first;
  const [count, setCount] = useState(12);
  useEffect(() => setCount(12), [id]);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  useEffect(() => {
    if (found.length && found.length < count && hasNextPage && !isFetchingNextPage)
      void fetchNextPage();
  }, [count, found.length, hasNextPage, isFetchingNextPage, fetchNextPage]);
  return {
    shown: list.slice(0, count),
    canMore: list.length > count || (!!found.length && !!hasNextPage),
    loading: isFetchingNextPage && list.length <= count,
    more: () => setCount((c) => c + 12),
  };
}
