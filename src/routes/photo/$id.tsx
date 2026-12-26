import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { AppShell } from "@/components/twitpic/AppShell";
import { Explore, RuledHeading } from "@/components/twitpic/SeoPage";
import { PhotoGrid } from "@/components/twitpic/Photos";
import { LoadMore, TagLinks } from "@/components/twitpic/RedgifsExtras";
import { useRelatedRedgifs } from "@/lib/twitpic/redgifsRelated";
import {
  SITE,
  canonical,
  categoryOfTags,
  fetchPhoto,
  fetchPhotos,
  jsonLd,
  photoTitle,
  type Photo,
} from "@/lib/twitpic/seo";

/** /photo/<id>: one photo at full size, with its tags and related photos. */
export const Route = createFileRoute("/photo/$id")({
  loader: async ({ params }): Promise<{ photo: Photo; related: Photo[] }> => {
    const photo = await fetchPhoto(params.id).catch(() => null);
    if (!photo) throw notFound();
    const c = categoryOfTags(photo.tags);
    const related = await fetchPhotos(c?.q ?? photo.tags[0] ?? "")
      .then((r) => r.photos.filter((p) => p.id !== photo.id).slice(0, 12))
      .catch(() => [] as Photo[]);
    return { photo, related };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { photo } = loaderData;
    const title = photoTitle(photo);
    const path = `/photo/${photo.id}`;
    const image = photo.hd ?? photo.poster;
    const description = `${title}: free nude photo${photo.user ? ` by ${photo.user}` : ""} on Xtube. Tags: ${photo.tags.join(", ")}.`;
    return {
      meta: [
        { title: `${title} — Xtube` },
        { name: "description", content: description },
        { property: "og:title", content: `${title} — Xtube` },
        { property: "og:description", content: description },
        { property: "og:image", content: image },
        { property: "og:url", content: `${SITE}${path}` },
      ],
      links: [canonical(path)],
      scripts: [
        jsonLd({
          "@context": "https://schema.org",
          "@type": "ImageObject",
          name: title,
          contentUrl: image,
          thumbnailUrl: photo.poster,
          url: `${SITE}${path}`,
          ...(photo.width ? { width: photo.width, height: photo.height } : {}),
          ...(photo.user ? { creator: { "@type": "Person", name: photo.user } } : {}),
          keywords: photo.tags.join(", "),
          isFamilyFriendly: false,
        }),
      ],
    };
  },
  component: PhotoPage,
});

function PhotoPage() {
  const { photo, related } = Route.useLoaderData();
  // Photos sharing its tags, 12 at a time (the category's trending ones until they arrive).
  const more = useRelatedRedgifs(photo.id, "i", related);
  const c = categoryOfTags(photo.tags);
  const tall = photo.height > photo.width;
  return (
    <AppShell>
      <main className="mx-auto max-w-4xl px-4 pb-32 pt-6">
        <h1 className="text-[24px] font-extrabold leading-tight tracking-tight md:text-[30px]">
          {photoTitle(photo)}
        </h1>
        <img
          src={photo.hd ?? photo.poster}
          alt={photoTitle(photo)}
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
          width={photo.width || undefined}
          height={photo.height || undefined}
          className={`mx-auto mt-4 h-auto w-full rounded-md bg-surface ${tall ? "max-w-md" : ""}`}
        />
        <p className="mt-3 text-[14px] text-muted-foreground">
          {photo.user && <>By {photo.user} · </>}
          <a
            href={`https://www.redgifs.com/watch/${photo.id}`}
            target="_blank"
            rel="noopener nofollow"
            className="underline"
          >
            On RedGIFs
          </a>
          {c && (
            <>
              {" · "}
              <Link to="/photos/$tag" params={{ tag: c.slug }} className="underline">
                More {c.name.toLowerCase()} photos
              </Link>
              {" · "}
              <Link to="/category/$slug" params={{ slug: c.slug }} className="underline">
                Full {c.name.toLowerCase()} videos
              </Link>
            </>
          )}
        </p>
        <TagLinks tags={photo.tags} kind="photos" />
        {more.shown.length > 0 && (
          <section className="mt-8">
            <RuledHeading>More like this</RuledHeading>
            <PhotoGrid photos={more.shown} />
            {more.canMore && (
              <LoadMore label="Load more photos" onClick={more.more} loading={more.loading} />
            )}
          </section>
        )}
        <Explore />
      </main>
    </AppShell>
  );
}
