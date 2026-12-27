import { describe, expect, it } from "vitest";
import { sortSearchResults } from "@/lib/twitpic/types";
import {
  looksRemoved,
  posterReplaced,
  notReallyAdult,
  parseTopics,
  topicWhere,
  colorSignature,
  colorOf,
  sameEvent,
  rankPeople,
  namesSearch,
  parsePairing,
  drawPlayButton,
  sceneWords,
  splitTags,
  lookFields,
  parseLookAnswer,
  topicCost,
  hashSecret,
  interleave,
  localSearchFilter,
  verifySecret,
  newSessionToken,
  tokenHash,
  passwordProblem,
  pinProblem,
  DEFAULT_LIMITS,
  parseLimits,
  CALL_CREDITS,
  getxRequest,
  retryWaitMs,
  harvestQuery,
  harvestPlan,
  parseUserInfo,
  vetCreator,
  captionTags,
  epornerSearchUrl,
  toFullVideo,
  relatedTerms,
  relatedQueries,
  rankRelated,
  sameScene,
  namesFromTitle,
  rankByTags,
  samePicture,
  isFullId,
  parseEvents,
  toPornhubVideo,
  pornhubSearchUrl,
  fullIdParts,
  interleaveFull,
  sortFull,
  sameTitle,
  titleQuery,
  type FullVideo,
  fullFitsPairing,
  parseEpornerOrder,
  pairingHides,
  applyPair,
  needsPairCheck,
  parsePairAnswer,
  discoveryQuery,
  creatorTopics,
  findPack,
  isAllowedOrigin,
  isCheckoutSessionId,
  bestVariant,
  cleanText,
  fromRow,
  fxStatusToVideo,
  rankByRelevance,
  relevantOnly,
  relevanceScore,
  parsePeopleAnswer,
  parsePeopleFilter,
  mergeSuggestions,
  parseGoogleSuggest,
  searchesFromKeys,
  suggestInput,
  truncatedIdRanges,
  isVoterId,
  fxVideo,
  parseRange,
  parseSearchPage,
  parseSort,
  parseTwitterDate,
  searchKey,
  searchQuery,
  sortVideos,
  DEFAULT_FEED,
  dedupeVideos,
  dHash,
  posterHashes,
  needsPosterHash,
  tinyPoster,
  sizedPoster,
  contentPlan,
  allowedBy,
  parseAdult,
  exclusions,
  mediaId,
  parseFeed,
  parseSafety,
  discount,
  toRow,
  toVideo,
  trendingQuery,
  type Video,
  trendNames,
} from "../../backend/twitpic-api/parse.ts";

const tweet = (over: Record<string, unknown> = {}) => ({
  type: "tweet",
  id: "1866000000000000001",
  url: "https://x.com/alice/status/1866000000000000001",
  text: "Look at this https://t.co/abc123",
  createdAt: "Tue Dec 10 07:00:30 +0000 2024",
  likeCount: 12000,
  retweetCount: 800,
  replyCount: 90,
  quoteCount: 10,
  viewCount: 900000,
  bookmarkCount: 50,
  lang: "en",
  possiblySensitive: false,
  author: {
    userName: "alice",
    name: "Alice",
    profilePicture: "https://pbs.twimg.com/a_normal.jpg",
    isBlueVerified: true,
  },
  extendedEntities: {
    media: [
      {
        type: "video",
        media_url_https: "https://pbs.twimg.com/thumb.jpg",
        original_info: { width: 720, height: 1280 },
        video_info: {
          duration_millis: 15400,
          variants: [
            { content_type: "application/x-mpegURL", url: "https://video.twimg.com/pl.m3u8" },
            { content_type: "video/mp4", bitrate: 632000, url: "https://video.twimg.com/320.mp4" },
            { content_type: "video/mp4", bitrate: 2176000, url: "https://video.twimg.com/720.mp4" },
            {
              content_type: "video/mp4",
              bitrate: 10368000,
              url: "https://video.twimg.com/1080.mp4",
            },
          ],
        },
      },
    ],
  },
  ...over,
});

describe("twitpic backend parsing", () => {
  it("parses classic X dates with offsets", () => {
    expect(parseTwitterDate("Tue Dec 10 07:00:30 +0000 2024")).toBe("2024-12-10T07:00:30.000Z");
    expect(parseTwitterDate("Tue Dec 10 09:00:30 +0200 2024")).toBe("2024-12-10T07:00:30.000Z");
    expect(parseTwitterDate("2024-12-10T07:00:30Z")).toBe("2024-12-10T07:00:30.000Z");
    expect(parseTwitterDate("nope")).toBeNull();
    expect(parseTwitterDate(undefined)).toBeNull();
  });

  it("picks the best MP4 under the bitrate cap", () => {
    expect(bestVariant(tweet().extendedEntities.media[0]!.video_info.variants)).toBe(
      "https://video.twimg.com/720.mp4",
    );
    expect(bestVariant([{ content_type: "video/mp4", bitrate: 9e6, url: "https://v/x.mp4" }])).toBe(
      "https://v/x.mp4",
    );
    expect(
      bestVariant([{ content_type: "application/x-mpegURL", url: "https://v/x.m3u8" }]),
    ).toBeNull();
  });

  it("turns a tweet into a video", () => {
    const v = toVideo(tweet())!;
    expect(v.id).toBe("1866000000000000001");
    expect(v.text).toBe("Look at this");
    expect(v.author).toEqual({
      handle: "alice",
      name: "Alice",
      avatar: "https://pbs.twimg.com/a_bigger.jpg",
      verified: true,
    });
    expect(v.video).toEqual({
      url: "https://video.twimg.com/720.mp4",
      poster: "https://pbs.twimg.com/thumb.jpg",
      durationMs: 15400,
      width: 720,
      height: 1280,
    });
    expect(v.stats.likes).toBe(12000);
    expect(v.stats.views).toBe(900000);
  });

  it("resolves retweets to the original and skips tweets without video", () => {
    const rt = tweet({ id: "5", retweeted_tweet: tweet({ id: "77" }) });
    expect(toVideo(rt)?.id).toBe("77");
    expect(toVideo(tweet({ extendedEntities: { media: [{ type: "photo" }] } }))).toBeNull();
  });

  it("reports tweets without media fields as missing so they can be looked up", () => {
    const page = parseSearchPage({
      tweets: [tweet(), tweet(), tweet({ id: "2", extendedEntities: undefined })],
      has_more: true,
      next_cursor: "c1",
    });
    expect(page.videos).toHaveLength(1);
    expect(page.missing).toHaveLength(1);
    expect(page.nextCursor).toBe("c1");
    expect(parseSearchPage({ tweets: [], has_more: false, next_cursor: "" }).nextCursor).toBeNull();
    expect(parseSearchPage(null).videos).toEqual([]);
  });

  it("builds video info from fxtwitter", () => {
    const fx = fxVideo({
      tweet: {
        media: {
          videos: [
            {
              type: "video",
              url: "https://video.twimg.com/a.mp4",
              thumbnail_url: "https://pbs/t.jpg",
              width: 1280,
              height: 720,
              duration: 12.5,
            },
          ],
        },
      },
    });
    expect(fx).toEqual({
      url: "https://video.twimg.com/a.mp4",
      poster: "https://pbs/t.jpg",
      durationMs: 12500,
      width: 1280,
      height: 720,
    });
    expect(toVideo(tweet({ extendedEntities: undefined }), fx)?.video.url).toBe(
      "https://video.twimg.com/a.mp4",
    );
    expect(fxVideo({})).toBeNull();
  });

  it("builds safe queries", () => {
    expect(trendingQuery("24h", 1_700_000_000_000)).toBe(
      "filter:native_video min_faves:1500 -filter:replies -filter:retweets since_time:1699913600 filter:safe",
    );
    expect(searchQuery("  cats \n dogs ")).toBe(
      "cats dogs filter:videos -filter:replies -filter:retweets filter:safe",
    );
    expect(searchQuery("   ")).toBeNull();
    expect(searchQuery("x".repeat(300))!.startsWith("x".repeat(100) + " ")).toBe(true);
    expect(searchKey(" Cats  Dogs")).toBe("search:cats dogs");
  });

  it("validates range and sort", () => {
    expect(parseRange("7d")).toBe("7d");
    expect(parseRange("bogus")).toBe("24h");
    expect(parseSort("views")).toBe("views");
    expect(parseSort(null)).toBe("trending");
  });

  it("ranks fresh fast videos above old ones when trending", () => {
    const now = Date.parse("2024-12-10T12:00:00Z");
    const old = {
      ...toVideo(
        tweet({ id: "1", createdAt: "Mon Dec 09 12:00:00 +0000 2024", likeCount: 20000 }),
      )!,
    };
    const fresh = {
      ...toVideo(tweet({ id: "2", createdAt: "Tue Dec 10 11:00:00 +0000 2024", likeCount: 8000 }))!,
    };
    expect(sortVideos([old, fresh], "trending", now, ALL).map((v) => v.id)).toEqual(["2", "1"]);
    expect(sortVideos([fresh, old], "likes", now, ALL).map((v) => v.id)).toEqual(["1", "2"]);
    expect(sortVideos([old, fresh], "latest", now, ALL).map((v) => v.id)).toEqual(["2", "1"]);
  });

  it("lets twitpic votes lift a video in the trending sort", () => {
    const now = Date.parse("2024-12-10T12:00:00Z");
    const a = toVideo(tweet({ id: "1", likeCount: 1000 }))!;
    const b = { ...toVideo(tweet({ id: "2", likeCount: 900 }))!, votes: 10 };
    expect(sortVideos([a, b], "trending", now, ALL).map((v) => v.id)).toEqual(["2", "1"]);
    expect(isVoterId("3f2a1c4e-1111-4a2b-9c3d-123456789abc")).toBe(true);
    expect(isVoterId("nope")).toBe(false);
  });

  it("never writes votes when upserting, and reads them back", () => {
    const v = toVideo(tweet())!;
    expect("vote_count" in toRow(v)).toBe(false);
    expect(fromRow({ ...toRow(v), vote_count: 7 }).votes).toBe(7);
  });

  it("round-trips through a database row", () => {
    const v = toVideo(tweet()) as Video;
    expect(fromRow(toRow(v))).toEqual(v);
    expect(cleanText("hi https://t.co/x1")).toBe("hi");
  });
});

describe("coins and credit guard", () => {
  it("bills GetXAPI a flat 100 credits ($0.001) per call", () => {
    expect(CALL_CREDITS).toBe(100);
  });
  it("defaults: near real-time refreshes, 100 free searches, coin prices", () => {
    expect(DEFAULT_LIMITS.ranges.live.refreshMin).toBe(10);
    for (const r of Object.values(DEFAULT_LIMITS.ranges))
      expect(r.refreshMin).toBeLessThanOrEqual(180);
    expect(DEFAULT_LIMITS.searchCost).toBe(1);
    expect(DEFAULT_LIMITS.refreshCost).toBe(2);
    expect(DEFAULT_LIMITS.freeSearchesPerDay).toBe(100);
    expect(DEFAULT_LIMITS.dailyCreditCap).toBe(200_000);
    expect(DEFAULT_LIMITS.packs.map((p) => [p.coins, p.cents])).toEqual([
      [50, 99],
      [300, 499],
      [800, 1199],
      [2000, 2499],
    ]);
    expect(findPack(DEFAULT_LIMITS.packs, "large")?.coins).toBe(300);
    expect(findPack(DEFAULT_LIMITS.packs, "free")).toBeNull();
  });
  it("reads admin limits safely", () => {
    expect(parseLimits(null)).toEqual(DEFAULT_LIMITS);
    expect(parseLimits({ bogus: 1 })).toEqual(DEFAULT_LIMITS);
    // Three free refreshes a day unless the admin changes it; kept within 0–100.
    expect(DEFAULT_LIMITS.freeRefreshesPerDay).toBe(3);
    expect(parseLimits({ freeRefreshesPerDay: 0 }).freeRefreshesPerDay).toBe(0);
    expect(parseLimits({ freeRefreshesPerDay: 999 }).freeRefreshesPerDay).toBe(100);
    const l = parseLimits({
      dailyCreditCap: "500000",
      freeSearchesPerDay: -5,
      searchCost: 0,
      refreshCost: 9999,
      paused: true,
      ranges: { live: { refreshMin: 1, pages: 50 }, "7d": { minFaves: 2000 } },
      packs: [
        { id: "Big", coins: 1000, cents: 10 },
        { id: "big", coins: 5, cents: 500 },
        { id: "bad id!", coins: 1, cents: 99 },
      ],
    });
    expect(l.dailyCreditCap).toBe(500_000);
    expect(l.freeSearchesPerDay).toBe(0);
    expect(l.searchCost).toBe(0);
    expect(l.refreshCost).toBe(1000);
    expect(l.paused).toBe(true);
    expect(l.ranges.live).toEqual({ refreshMin: 5, pages: 10, minFaves: 300 });
    expect(l.ranges["7d"].minFaves).toBe(2000);
    expect(l.ranges["24h"]).toEqual(DEFAULT_LIMITS.ranges["24h"]);
    // Duplicate and malformed ids dropped; Stripe's $0.50 minimum enforced.
    expect(l.packs).toEqual([{ id: "big", coins: 1000, cents: 50 }]);
    expect(parseLimits({ packs: [] }).packs).toEqual(DEFAULT_LIMITS.packs);
  });
  it("uses the admin's like threshold in the trending query", () => {
    expect(trendingQuery("live", 1_700_000_000_000, 42)).toContain("min_faves:42 ");
  });
  it("only sends buyers back to known sites", () => {
    expect(isAllowedOrigin("https://twitpic.lovable.app")).toBe(true);
    expect(isAllowedOrigin("https://cornhub-videos.lovable.app")).toBe(true);
    expect(isAllowedOrigin("https://cornhub-videos.lovable.app.evil.com")).toBe(false);
    expect(isAllowedOrigin("http://localhost:5173")).toBe(true);
    expect(isAllowedOrigin("https://evil.com")).toBe(false);
    expect(isAllowedOrigin("https://lovable.app.evil.com")).toBe(false);
    expect(isAllowedOrigin("http://twitpic.lovable.app")).toBe(false);
    expect(isAllowedOrigin("https://twitpic.com", ["https://twitpic.com"])).toBe(true);
    expect(isAllowedOrigin(null)).toBe(false);
  });
  it("recognises Stripe Checkout session ids", () => {
    expect(isCheckoutSessionId("cs_test_a1B2c3D4e5F6g7")).toBe(true);
    expect(isCheckoutSessionId("cs_live_a1B2c3D4e5F6g7")).toBe(true);
    expect(isCheckoutSessionId("cs_test_../../x")).toBe(false);
    expect(isCheckoutSessionId(42)).toBe(false);
  });
});

describe("admin account", () => {
  it("requires a 10+ character password and a 4-8 digit PIN", () => {
    expect(passwordProblem("short")).not.toBeNull();
    expect(passwordProblem("long enough pass")).toBeNull();
    expect(pinProblem("123")).not.toBeNull();
    expect(pinProblem("12a4")).not.toBeNull();
    expect(pinProblem("123456")).toBeNull();
    expect(pinProblem(1234)).not.toBeNull();
  });
  it("hashes with a salt and verifies", async () => {
    const h = await hashSecret("correct horse", 1000);
    expect(h).toMatch(/^pbkdf2\$1000\$/);
    expect(h).not.toBe(await hashSecret("correct horse", 1000));
    expect(await verifySecret("correct horse", h)).toBe(true);
    expect(await verifySecret("wrong horse", h)).toBe(false);
    expect(await verifySecret("x", "garbage")).toBe(false);
  });
  it("makes unguessable session tokens and stores only their hash", async () => {
    const a = await newSessionToken();
    const b = await newSessionToken();
    expect(a.token).not.toBe(b.token);
    expect(a.token.length).toBeGreaterThanOrEqual(40);
    expect(a.hash).toBe(await tokenHash(a.token));
    expect(a.hash).not.toContain(a.token);
  });

  describe("feed curation", () => {
    const now = Date.parse("2024-12-10T12:00:00Z");
    const vid = (
      id: string,
      o: {
        media?: string;
        ms?: number;
        w?: number;
        h?: number;
        likes?: number;
        handle?: string;
        text?: string;
      } = {},
    ) => {
      const v = toVideo(tweet({ id, likeCount: o.likes ?? 1000 }))!;
      return {
        ...v,
        text: o.text ?? v.text,
        author: { ...v.author, handle: o.handle ?? `user${id}` },
        video: {
          ...v.video,
          url: `https://video.twimg.com/amplify_video/${o.media ?? "9" + id}/vid/avc1/720x1280/a.mp4`,
          durationMs: o.ms ?? 10_000 + Number(id),
          width: o.w ?? 720,
          height: o.h ?? 1280,
        },
      };
    };

    it("reads the media id from the MP4 URL", () => {
      expect(mediaId("https://video.twimg.com/ext_tw_video/123/pu/vid/a.mp4")).toBe("123");
      expect(mediaId("https://example.com/a.mp4")).toBeNull();
    });

    it("keeps one copy of a re-shared or re-uploaded video, the most engaging one", () => {
      const original = vid("1", { media: "77", likes: 5000 });
      const reshare = vid("2", { media: "77", likes: 9000 });
      const reupload = vid("3", { ms: 174_098, w: 1280, h: 720 });
      const reupload2 = vid("4", { ms: 174_098, w: 1920, h: 1080 });
      const otherShape = vid("5", { ms: 174_098, w: 720, h: 720 });
      const short = [vid("6", { ms: 1500 }), vid("7", { ms: 1500 })];
      expect(
        dedupeVideos([original, reshare, reupload, reupload2, otherShape, ...short]).map(
          (v) => v.id,
        ),
      ).toEqual(["1", "3", "5", "6", "7"]);
      expect(sortVideos([original, reshare], "likes", now).map((v) => v.id)).toEqual(["2"]);
      expect(sortVideos([original, reshare], "likes", now, ALL)).toHaveLength(2);
    });

    it("drops re-uploads whose poster looks the same, even with a new media id and length", () => {
      const a = { ...vid("1", { ms: 46_368 }), posterHash: "f0f0f0f0f0f0f0f0" };
      const b = { ...vid("2", { ms: 46_371 }), posterHash: "f0f0f0f0f0f0f0f1" }; // 1 bit off
      const c = { ...vid("3", { ms: 46_400 }), posterHash: "0f0f0f0f0f0f0f0f" }; // different picture
      const wide = { ...vid("4", { w: 1280, h: 720 }), posterHash: "f0f0f0f0f0f0f0f0" }; // other shape
      expect(dedupeVideos([a, b, c, wide]).map((v) => v.id)).toEqual(["1", "3", "4"]);
    });

    it("drops a zoomed-in re-edit when a crop matches at 95% or better", () => {
      // Whole picture, then the 80% and 64% centre crops.
      const a = {
        ...vid("1", { ms: 30_163 }),
        posterHash: "f0f0f0f0f0f0f0f0:0123456789abcdef:aaaaaaaaaaaaaaaa",
      };
      // Its whole picture is the first one's 80% crop, 2 bits off.
      const zoomed = {
        ...vid("2", { ms: 2_366 }),
        posterHash: "0123456789abcdee:1111111111111111:",
      };
      // 4 bits off a crop: under 95%, so a different video.
      const near = { ...vid("3", { ms: 9_000 }), posterHash: "0123456789abc000:2222222222222222:" };
      // A screen recording a little wider than the original, same picture.
      const wider = {
        ...vid("4", { ms: 31_000, w: 2000, h: 1000 }),
        posterHash: "f0f0f0f0f0f0f0f1",
      };
      const tall = vid("5", { ms: 31_000, w: 1000, h: 2000 });
      expect(
        dedupeVideos([
          { ...a, video: { ...a.video, width: 1600, height: 900 } },
          zoomed,
          near,
          wider,
          { ...tall, posterHash: "f0f0f0f0f0f0f0f0" },
        ]).map((v) => v.id),
      ).toEqual(["1", "3", "5"]);
    });

    it("hashes the whole poster and its centre crops", () => {
      const w = 36;
      const h = 64;
      const ramp = Array.from({ length: w * h }, (_, i) => 255 - ((i % w) * 255) / w);
      expect(posterHashes(ramp, w, h)).toBe("ffffffffffffffff:ffffffffffffffff:ffffffffffffffff");
      expect(posterHashes(new Array(w * h).fill(0), w, h)).toBe("::");
      expect(needsPosterHash(null)).toBe(true);
      expect(needsPosterHash("f0f0f0f0f0f0f0f0")).toBe(true);
      expect(needsPosterHash("")).toBe(true);
      expect(needsPosterHash("::")).toBe(false);
    });

    it("hashes a poster by brightness steps and skips flat frames", () => {
      const w = 36;
      const h = 64;
      const ramp = Array.from({ length: w * h }, (_, i) => 255 - ((i % w) * 255) / w);
      expect(dHash(ramp, w, h)).toBe("ffffffffffffffff");
      expect(dHash(new Array(w * h).fill(0), w, h)).toBe("");
      expect(tinyPoster("https://pbs.twimg.com/amplify_video_thumb/1/img/a.jpg")).toBe(
        "https://pbs.twimg.com/amplify_video_thumb/1/img/a?format=jpg&name=tiny",
      );
      expect(tinyPoster("https://example.com/a.jpg")).toBeNull();
    });

    it("spreads accounts and hashtags out like X's diversity discount", () => {
      expect(discount(0, 0.5, 0.25)).toBe(1);
      expect(discount(1, 0.5, 0.25)).toBe(0.625);
      const feed = { ...DEFAULT_FEED, maxPerAuthor: 0, maxPerTopic: 0 };
      const a1 = vid("1", { handle: "fan", likes: 3000 });
      const a2 = vid("2", { handle: "fan", likes: 2900 });
      const b = vid("3", { handle: "other", likes: 2000 });
      expect(sortVideos([a1, a2, b], "trending", now, feed).map((v) => v.id)).toEqual([
        "1",
        "3",
        "2",
      ]);
      const t1 = vid("4", { text: "wow #Show", likes: 3000 });
      const t2 = vid("5", { text: "omg #show", likes: 2900 });
      const t3 = vid("6", { text: "news", likes: 2200 });
      expect(sortVideos([t1, t2, t3], "trending", now, feed).map((v) => v.id)).toEqual([
        "4",
        "6",
        "5",
      ]);
      const capped = sortVideos([a1, a2, b], "likes", now, { ...DEFAULT_FEED, maxPerAuthor: 1 });
      expect(capped.map((v) => v.id)).toEqual(["1", "3"]);
    });

    it("caps how many videos one hashtag gets in a ranking", () => {
      const clips = ["1", "2", "3", "4", "5"].map((id, i) =>
        vid(id, { handle: `fan${id}`, text: `clip ${id} #JeoLee`, likes: 5000 - i * 100 }),
      );
      const other = vid("9", { handle: "news", text: "news", likes: 100 });
      const feed = { ...ALL, maxPerTopic: 3 };
      expect(sortVideos([...clips, other], "likes", now, feed).map((v) => v.id)).toEqual([
        "1",
        "2",
        "3",
        "9",
      ]);
      expect(parseFeed({ maxPerTopic: 500 }).maxPerTopic).toBe(100);
      expect(parseFeed({}).maxPerTopic).toBe(3);
    });

    it("merges X's default and sensitive search results, taking turns", () => {
      const a = [vid("1", { likes: 10 }), vid("2", { likes: 5 })];
      const b = [vid("3", { likes: 900 }), vid("1", { likes: 10 }), vid("4", { likes: 1 })];
      expect(interleave(a, b).map((v) => v.id)).toEqual(["3", "1", "2", "4"]);
      expect(interleave(a, []).map((v) => v.id)).toEqual(["1", "2"]);
    });

    it("filters blocked words, accounts and lengths, and keeps them out of searches", () => {
      const feed = parseFeed({
        blockedWords: "Spoiler\n#jeolee, two words, bad:op, x".split("\n").join("\n"),
        blockedHandles: ["@SpamBot", "not a handle"],
        minDurationSec: 5,
      });
      expect(feed.blockedWords).toEqual(["spoiler", "#jeolee", "two words", "x"]);
      expect(feed.blockedHandles).toEqual(["spambot"]);
      expect(exclusions(feed)).toBe(' -spoiler -#jeolee -"two words" -x -from:spambot');
      expect(trendingQuery("24h", 1_700_000_000_000, 10, feed)).toContain("-from:spambot");
      expect(searchQuery("cats", feed)).toContain(' -"two words"');
      const kept = sortVideos(
        [
          vid("1", { text: "big SPOILER" }),
          vid("2", { handle: "SpamBot" }),
          vid("3", { ms: 3000 }),
          vid("4"),
        ],
        "latest",
        now,
        feed,
      );
      expect(kept.map((v) => v.id)).toEqual(["4"]);
    });

    it("clamps feed settings", () => {
      const f = parseFeed({
        gravity: 9,
        authorDecay: -1,
        weights: { likes: "2.5", views: "x" },
        maxPerAuthor: 500,
      });
      expect(f.gravity).toBe(3);
      expect(f.authorDecay).toBe(0);
      expect(f.weights.likes).toBe(2.5);
      expect(f.weights.views).toBe(DEFAULT_FEED.weights.views);
      expect(f.maxPerAuthor).toBe(100);
      expect(parseLimits({}).feed).toEqual(DEFAULT_FEED);
    });
  });

  it("asks X for safe, sensitive-only or all videos", () => {
    // The 18+ build always pulls sensitive videos only, whatever the viewer sends.
    expect(parseSafety(null)).toBe("only");
    expect(parseSafety("1")).toBe("only");
    expect(parseSafety("0")).toBe("only");
    expect(trendingQuery("live", 1_700_000_000_000, 300, DEFAULT_FEED, true)).toContain(
      "since_time:1699978400 -filter:safe",
    );
    expect(searchQuery("cats", DEFAULT_FEED, "only")).toMatch(/ -filter:safe$/);
    expect(searchQuery("cats", DEFAULT_FEED, "all")).not.toContain("filter:safe");
    // Rows never write the flag themselves, so a later safe pull can't clear a sensitive mark.
    const v = { ...toVideo(tweet())!, sensitive: true };
    expect("sensitive" in toRow(v)).toBe(false);
    expect(fromRow({ ...toRow(v), sensitive: true }).sensitive).toBe(true);
  });
});

/** Every video shown: no dedupe, diversity or caps, for tests about plain ordering. */
const ALL = {
  ...DEFAULT_FEED,
  dedupe: false,
  authorDecay: 1,
  topicDecay: 1,
  maxPerAuthor: 0,
  maxPerTopic: 0,
};

describe("trendNames", () => {
  it("keeps names in rank order, drops duplicates, blanks and long ones", () => {
    expect(
      trendNames([
        { trend: { name: "#WWE", rank: 2, target: { query: "#WWE" } } },
        { trend: { name: "Lakers", rank: 1 } },
        { trend: { name: "lakers", rank: 3 } },
        { trend: { name: "" } },
        { trend: { name: "x".repeat(41), rank: 4 } },
        { trend: { name: "Taylor Swift", rank: 5 } },
      ]),
    ).toEqual(["Lakers", "#WWE", "Taylor Swift"]);
    expect(trendNames([])).toEqual([]);
  });

  it("splits 18+ adult videos from other sensitive ones", () => {
    // The 18+ build shows confirmed adult videos only, whatever the viewer sends.
    expect(parseAdult("show")).toBe("only");
    expect(parseAdult(undefined)).toBe("only");

    expect(contentPlan("safe", "hide")).toEqual({ pull: "safe", where: "sensitive=eq.false" });
    expect(contentPlan("safe", "show").pull).toBe("all");
    expect(contentPlan("all", "only")).toEqual({
      pull: "only",
      where: "sensitive=eq.true&adult=eq.true",
    });
    expect(contentPlan("only", "hide").where).toBe("sensitive=eq.true&adult=eq.false");

    const safe = { sensitive: false };
    const gore = { sensitive: true, adult: false };
    const porn = { sensitive: true, adult: true };
    const unchecked = { sensitive: true };
    const see = (s: "safe" | "all" | "only", a: "hide" | "show" | "only") =>
      [safe, gore, porn, unchecked].map((v) => allowedBy(v, s, a));
    expect(see("safe", "hide")).toEqual([true, false, false, false]);
    expect(see("all", "hide")).toEqual([true, true, false, false]);
    expect(see("safe", "show")).toEqual([true, false, true, false]);
    expect(see("all", "show")).toEqual([true, true, true, true]);
    expect(see("only", "hide")).toEqual([false, true, false, false]);
    expect(see("only", "show")).toEqual([false, true, true, true]);
    expect(see("all", "only")).toEqual([false, false, true, false]);

    expect(sizedPoster("https://pbs.twimg.com/amplify_video_thumb/1/img/abc.jpg", "small")).toBe(
      "https://pbs.twimg.com/amplify_video_thumb/1/img/abc?format=jpg&name=small",
    );
  });
});

describe("saved-video search (when X can't be reached)", () => {
  it("needs every word in the text, author name or handle", () => {
    expect(localSearchFilter("Busty  Blonde!")).toBe(
      "and=(or(text.ilike.*busty*,author_name.ilike.*busty*,author_handle.ilike.*busty*)," +
        "or(text.ilike.*blonde*,author_name.ilike.*blonde*,author_handle.ilike.*blonde*))",
    );
  });
  it("drops characters that would break the filter, and empty searches", () => {
    expect(localSearchFilter("a,b)(*.")).toBeNull();
    expect(localSearchFilter("é_x),(")).toBe(
      "and=(or(text.ilike.*é_x*,author_name.ilike.*é_x*,author_handle.ilike.*é_x*))",
    );
  });
});

describe("share links", () => {
  it("finds the ids a cut-off code could have come from", () => {
    // "2xlWZb7" decodes to 144157215877; the full code was 4 characters longer.
    const ranges = truncatedIdRanges("144157215877");
    const id = 2130115458632237471n;
    expect(ranges.some(([lo, hi]) => BigInt(lo) <= id && id <= BigInt(hi))).toBe(true);
    for (const [lo, hi] of ranges) {
      expect(lo).toHaveLength(19);
      expect(hi).toHaveLength(19);
    }
    expect(truncatedIdRanges("2130115458632237471")).toEqual([]);
    expect(truncatedIdRanges("abc")).toEqual([]);
  });

  it("builds a video from an FxTwitter status", () => {
    const body = {
      tweet: {
        id: "2130115458632237471",
        url: "https://x.com/someone/status/2130115458632237471",
        text: "hello",
        author: {
          screen_name: "someone",
          name: "Some One",
          avatar_url: "https://pbs.twimg.com/a.jpg",
        },
        created_timestamp: 1765000000,
        likes: 10,
        retweets: 2,
        replies: 1,
        views: 500,
        bookmarks: 3,
        lang: "en",
        possibly_sensitive: true,
        media: {
          videos: [
            {
              url: "https://video.twimg.com/v.mp4",
              thumbnail_url: "https://pbs.twimg.com/t.jpg",
              width: 720,
              height: 1280,
              duration: 12.5,
            },
          ],
        },
      },
    };
    const v = fxStatusToVideo(body);
    expect(v?.id).toBe("2130115458632237471");
    expect(v?.author.handle).toBe("someone");
    expect(v?.sensitive).toBe(true);
    expect(v?.stats.likes).toBe(10);
    expect(v?.video.url).toContain("video.twimg.com");
    expect(v?.createdAt).toBe(new Date(1765000000 * 1000).toISOString());
    expect(fxStatusToVideo({ tweet: { ...body.tweet, media: {} } })).toBeNull();
    expect(fxStatusToVideo({})).toBeNull();
  });
});

describe("search autocomplete", () => {
  it("reads Google's answer", () => {
    expect(parseGoogleSuggest(["bus", ["busty", "bus times", 3, ""]])).toEqual([
      "busty",
      "bus times",
    ]);
    expect(parseGoogleSuggest({})).toEqual([]);
  });
  it("reads past searches from cache keys", () => {
    expect(searchesFromKeys(["search:busty|sensitive", "search:bus driver", "trends"])).toEqual([
      "busty",
      "bus driver",
    ]);
  });
  it("puts Xtube searches first, drops repeats and the typed text", () => {
    expect(mergeSuggestions("bus", ["busty", "bus"], ["Busty", "bus times", "bus 12"], 3)).toEqual([
      "busty",
      "bus times",
      "bus 12",
    ]);
    expect(suggestInput("  hello   world ")).toBe("hello world");
    expect(suggestInput("   ")).toBeNull();
  });
});

describe("people filter", () => {
  it("reads the classifier's answer", () => {
    expect(parsePeopleAnswer('{"people":"female"}')).toBe("female");
    expect(parsePeopleAnswer('{"people":"Male"}')).toBe("male");
    expect(parsePeopleAnswer("mixed")).toBe("mixed");
    expect(parsePeopleAnswer('{"people":"cat"}')).toBeNull();
    expect(parsePeopleAnswer(undefined)).toBeNull();
  });
  it("accepts only women or men as a filter", () => {
    expect(parsePeopleFilter("female")).toBe("female");
    expect(parsePeopleFilter("male")).toBe("male");
    expect(parsePeopleFilter("mixed")).toBe("all");
    expect(parsePeopleFilter(null)).toBe("all");
  });
  it("prices the unlock in the limits, editable by the admin", () => {
    expect(parseLimits({}).peopleFilterCost).toBe(1000);
    expect(parseLimits({ peopleFilterCost: 2500 }).peopleFilterCost).toBe(2500);
  });
});

describe("search relevance", () => {
  const vid = (text: string, likes = 0, name = "Someone", handle = "someone") => ({
    text,
    author: { name, handle },
    likes,
  });
  it("ranks by how well the words match, not by likes", () => {
    const list = [
      vid("random clip with lots of likes", 1_000_000),
      vid("my cat does a backflip", 5),
      vid("cat video", 10),
      vid("a backflip", 50_000),
    ];
    const ranked = rankByRelevance(list, "cat backflip").map((v) => v.text);
    expect(ranked[0]).toBe("my cat does a backflip");
    expect(ranked.at(-1)).toBe("random clip with lots of likes");
  });
  it("prefers whole words, then the author, and keeps ties in order", () => {
    expect(relevanceScore(vid("sexy back"), "sexy")).toBeGreaterThan(
      relevanceScore(vid("sexyyy"), "sexy"),
    );
    expect(relevanceScore(vid("hello", 0, "Sexy Name"), "sexy")).toBeGreaterThan(0);
    expect(relevanceScore(vid("nothing here"), "sexy")).toBe(0);
    expect(relevanceScore(vid("see https://t.co/sexy"), "sexy")).toBe(0);
    const ties = [vid("a"), vid("b")];
    expect(rankByRelevance(ties, "zzz").map((v) => v.text)).toEqual(["a", "b"]);
  });
});

describe("search result sorting", () => {
  it("re-sorts a copy and keeps relevance order by default", () => {
    const mk = (id: string, likes: number, views: number, createdAt: string) =>
      ({ id, stats: { likes, views }, createdAt }) as unknown as Video;
    const list = [
      mk("a", 1, 30, "2026-01-01"),
      mk("b", 9, 10, "2026-03-01"),
      mk("c", 5, 20, "2026-02-01"),
    ];
    expect(sortSearchResults(list, "relevant")).toBe(list);
    expect(sortSearchResults(list, "likes").map((v) => v.id)).toEqual(["b", "c", "a"]);
    expect(sortSearchResults(list, "views").map((v) => v.id)).toEqual(["a", "c", "b"]);
    expect(sortSearchResults(list, "newest").map((v) => v.id)).toEqual(["b", "c", "a"]);
    expect(list.map((v) => v.id)).toEqual(["a", "b", "c"]);
  });
});

describe("search relevance filter", () => {
  it("drops results that don't contain the search", () => {
    const vid = (text: string, handle = "someone") => ({ text, author: { name: "A", handle } });
    const out = relevantOnly(
      [
        vid("busty edit"),
        vid("whole bussy into it"),
        vid("lucia was killin that"),
        vid("hi", "BustyTheAmazon"),
      ],
      "busty",
    ).map((v) => v.text);
    expect(out).toEqual(["busty edit", "hi"]);
    expect(relevantOnly([vid("sloppy kiss")], "sloppy blowjob")).toHaveLength(0);
    expect(relevantOnly([vid("so sloppy, best blowjobs")], "sloppy blowjob")).toHaveLength(1);
    expect(relevantOnly([vid("a b c")], "a1 b1 c1 d1")).toHaveLength(0);
    expect(relevantOnly([vid("aa bb cc")], "aa bb cc dd")).toHaveLength(1);
    expect(relevantOnly([vid("random")], "sloppy blowjob")).toHaveLength(0);
    expect(relevantOnly([vid("random")], "🔥")).toHaveLength(1);
  });
  it("defaults to ten pages, admin-editable from 1 to 10", () => {
    expect(parseLimits({}).searchPages).toBe(10);
    expect(parseLimits({ searchPages: 4 }).searchPages).toBe(4);
    expect(parseLimits({ searchPages: 50 }).searchPages).toBe(10);
  });
});

describe("looksRemoved", () => {
  it("drops X's takedown card and posters nobody could read", () => {
    expect(looksRemoved({ poster_hash: "a:b:c", visual_tags: ["removed-notice"] })).toBe(true);
    expect(looksRemoved({ poster_hash: "::", visual_tags: [] })).toBe(true);
  });
  it("keeps videos still waiting for a look, or with a readable poster", () => {
    expect(looksRemoved({ poster_hash: "::", visual_tags: null })).toBe(false);
    expect(looksRemoved({ poster_hash: "::", visual_tags: ["sports"] })).toBe(false);
    expect(looksRemoved({ poster_hash: "a:b:c", visual_tags: [] })).toBe(false);
  });
});

describe("notReallyAdult", () => {
  it("drops 18+ from a drawing with no person or skin unless it scores very high", () => {
    expect(notReallyAdult("none", ["cartoon", "text-on-screen"], 0.564)).toBe(true);
    expect(notReallyAdult("none", ["cartoon"], 0.9)).toBe(false);
  });
  it("asks more of a stage, studio or sport setting without bare skin", () => {
    expect(notReallyAdult("mixed", ["stage", "dancing", "solo"], 0.57)).toBe(true);
    expect(notReallyAdult("male", ["studio", "talking"], 0.68)).toBe(true);
    expect(notReallyAdult("mixed", ["stage", "dancing"], 0.75)).toBe(false);
    expect(notReallyAdult("female", ["stage", "lingerie"], 0.55)).toBe(false);
    expect(notReallyAdult("female", ["bedroom", "posing"], 0.57)).toBe(false);
  });
  it("keeps pictures with a person, bare skin, or not looked at yet", () => {
    expect(notReallyAdult("female", ["posing"], 0.55)).toBe(false);
    expect(notReallyAdult("none", ["cartoon", "nude"], 0.55)).toBe(false);
    expect(notReallyAdult(null, null, 0.55)).toBe(false);
    expect(notReallyAdult("none", null, 0.55)).toBe(false);
  });
});

describe("posterReplaced", () => {
  const was = "7587075d334f4f3e:4585475cbbab4ece:29c68f1efb619b8f|2400";
  it("spots a poster swapped for X's takedown card", () => {
    expect(posterReplaced(was, "::")).toBe(true);
    expect(posterReplaced(was, "::|ff00")).toBe(true);
    expect(posterReplaced(was, "8a78f8a2ccb0b0c1:0000:0000|00")).toBe(true);
  });
  it("keeps the same picture, re-encoded or unchanged", () => {
    expect(posterReplaced(was, was)).toBe(false);
    expect(posterReplaced(was, "7587075d334f4f3f:4585475cbbab4ece:29c68f1efb619b8f|2400")).toBe(
      false,
    );
  });
  it("leaves posters that were flat or unhashed when stored as they were judged", () => {
    expect(posterReplaced("::", "::")).toBe(false);
    expect(posterReplaced(null, "::")).toBe(false);
    expect(posterReplaced(was, "")).toBe(false);
  });
});

describe("topic filters", () => {
  it("reads only hide and only from the request", () => {
    const p = new URLSearchParams("memes=hide&violence=bogus");
    expect(parseTopics(p)).toEqual({ memes: "hide" });
  });
  it("builds the database filter", () => {
    expect(topicWhere({})).toBe("");
    expect(topicWhere({ memes: "only" })).toBe("visual_tags=ov.{meme}");
    expect(topicWhere({ memes: "hide", violence: "hide" })).toBe(
      "and=(or(visual_tags.is.null,visual_tags.not.cs.{meme}),or(visual_tags.is.null,visual_tags.not.cs.{violence}))",
    );
  });
});

describe("topic prices", () => {
  it("makes violence free by default and keeps memes paid", () => {
    expect(topicCost(DEFAULT_LIMITS, "violence")).toBe(0);
    expect(topicCost(DEFAULT_LIMITS, "memes")).toBe(300);
  });
});

describe("same event, other angle", () => {
  // A picture whose pixels are all one colour, as RGBA.
  const flat = (r: number, g: number, b: number, n = 64) =>
    Array.from({ length: n }, () => [r, g, b, 255]).flat();
  const hash = (rgba: number[]) =>
    `0123456789abcdef::|${colorSignature(rgba, 8, rgba.length / 32)}`;
  const purple = hash([...flat(150, 80, 220, 48), ...flat(240, 230, 250, 16)]);
  const purple2 = hash([...flat(140, 90, 210, 44), ...flat(250, 240, 250, 20)]);
  const street = hash([...flat(120, 110, 100, 40), ...flat(40, 120, 60, 24)]);
  const at = (h: number) => new Date(Date.UTC(2026, 11, 10, h)).toISOString();

  it("needs a colour signature to be redone", () => {
    expect(needsPosterHash("a:b:c")).toBe(true);
    expect(needsPosterHash(purple)).toBe(false);
    expect(needsPosterHash("::")).toBe(false);
    expect(colorOf(purple)?.length).toBe(64);
  });
  it("groups clips of one moment posted close together", () => {
    const tags = ["dancing", "dress", "group"];
    expect(
      sameEvent(
        { posterHash: purple, createdAt: at(10), tags, people: "mixed" },
        { posterHash: purple2, createdAt: at(11), tags: ["dancing", "dress"], people: "mixed" },
      ),
    ).toBe(true);
  });
  it("keeps apart other colours, other days, other people or other scenes", () => {
    const a = { posterHash: purple, createdAt: at(10), tags: ["dancing", "dress"] };
    expect(sameEvent(a, { posterHash: street, createdAt: at(10), tags: a.tags })).toBe(false);
    expect(sameEvent(a, { ...a, posterHash: purple2, createdAt: at(23) })).toBe(false);
    expect(sameEvent(a, { ...a, posterHash: purple2, tags: ["sports", "outdoors"] })).toBe(false);
    expect(
      sameEvent({ ...a, people: "female" }, { ...a, posterHash: purple2, people: "male" }),
    ).toBe(false);
  });

  // The same airport walk filmed by two fans: lit differently, described alike by the vision model.
  const hall = hash([...flat(150, 80, 220, 36), ...flat(60, 60, 70, 28)]);
  const scene = sceneWords(
    "airport terminal, man walking, black jacket, white cap, crowd, cameras",
  );
  const scene2 = sceneWords("Airport terminal: man walking in black jacket and white cap, cameras");

  it("turns a scene description into words to compare", () => {
    expect(scene).toEqual([
      "airport",
      "terminal",
      "man",
      "walking",
      "black",
      "jacket",
      "white",
      "cap",
      "crowd",
      "camera",
    ]);
    expect(sceneWords(42)).toEqual([]);
    expect(
      parseLookAnswer('{"people":"male","tags":["outdoors"],"scene":"Red car, rainy street"}'),
    ).toEqual({
      people: "male",
      tags: ["outdoors"],
      scene: ["red", "car", "rainy", "street"],
    });
    expect(splitTags(["sports", "s:stage", "s:red"])).toEqual({
      tags: ["sports"],
      scene: ["stage", "red"],
    });
    expect(lookFields(["s:stage"])).toEqual({ scene: ["stage"] });
    expect(lookFields(null)).toEqual({});
  });
  it("groups clips the vision model described alike even when their colours differ more", () => {
    const a = { posterHash: purple, createdAt: at(10), tags: ["indoors"] };
    const b = { posterHash: hall, createdAt: at(12), tags: ["crowd"] };
    expect(sameEvent(a, b)).toBe(false);
    expect(sameEvent({ ...a, scene }, { ...b, scene: scene2 })).toBe(true);
    // Described alike but nothing alike in colour, or a day apart: other moments.
    expect(sameEvent({ ...a, scene }, { ...b, posterHash: street, scene: scene2 })).toBe(false);
    expect(sameEvent({ ...a, scene }, { ...b, createdAt: at(30), scene: scene2 })).toBe(false);
    // Only a few words in common: not enough.
    expect(
      sameEvent({ ...a, scene }, { ...b, scene: sceneWords("airport, man, sunglasses, car") }),
    ).toBe(false);
  });
});

describe("link-preview play button", () => {
  it("draws a white triangle on a darkened disc in the middle, nothing at the edges", () => {
    const w = 200;
    const h = 100;
    const px = new Uint8Array(w * h * 4).fill(100);
    drawPlayButton(px, w, h);
    const at = (x: number, y: number) => px[(y * w + x) * 4]!;
    expect(at(101, 50)).toBe(255);
    expect(at(94, 42)).toBeLessThan(100);
    expect(at(5, 5)).toBe(100);
    expect(at(195, 95)).toBe(100);
  });
});

describe("couples filter", () => {
  it("hides the other pairings, keeps untagged videos, and is off for older apps", () => {
    expect(parsePairing(null)).toBe("all");
    expect(parsePairing("gay")).toBe("gay");
    expect(topicWhere({}, "all")).toBe("");
    expect(topicWhere({}, "straight")).toBe(
      "and=(or(visual_tags.is.null,visual_tags.not.ov.{pair-mm,pair-ff,trans,femboy}),or(people.is.null,people.neq.male,and(or(adult.is.null,adult.is.false),or(visual_tags.is.null,visual_tags.not.ov.{couple,nude,topless},visual_tags.cs.{solo}))))",
    );
    expect(topicWhere({ memes: "hide" }, "lesbian")).toBe(
      "and=(or(visual_tags.is.null,visual_tags.not.cs.{meme}),or(visual_tags.is.null,visual_tags.not.ov.{pair-mf,pair-mm,trans,femboy}),or(people.is.null,people.neq.male,and(or(adult.is.null,adult.is.false),or(visual_tags.is.null,visual_tags.not.ov.{couple,nude,topless},visual_tags.cs.{solo}))))",
    );
    // Gay viewers keep 18+ videos of men; only mixed and women-only pairings are hidden.
    expect(topicWhere({}, "gay")).toBe(
      "and=(or(visual_tags.is.null,visual_tags.not.ov.{pair-mf,pair-ff,trans}))",
    );
  });
});

describe("ads & promos filter", () => {
  it("hides promo-tagged videos and is always free", () => {
    expect(topicWhere({ ads: "hide" })).toBe(
      "and=(or(visual_tags.is.null,visual_tags.not.cs.{promo}))",
    );
    expect(parseTopics(new URLSearchParams("ads=hide"))).toEqual({ ads: "hide" });
  });
});

describe("people named by a search", () => {
  const users = [
    { name: "Honey Cash", screen_name: "honeycashh", followers_count: 90000 },
    { name: "Sasha Colby", screen_name: "sashacolby", followers_count: 500000 },
    { name: "Honey_Official", screen_name: "RealSashaHoney", followers_count: 4000 },
  ];
  it("puts the account whose name and handle hold every word first, whatever its following", () => {
    expect(rankPeople(users, "Honey Sasha").map((u) => u.screen_name)).toEqual([
      "RealSashaHoney",
      "sashacolby",
      "honeycashh",
    ]);
    expect(namesSearch(users[2]!, "honey sasha")).toBe(true);
    expect(namesSearch(users[0]!, "honey sasha")).toBe(false);
  });
});

describe("GetXAPI", () => {
  it("builds requests with Bearer auth and no empty cursor", () => {
    const r = getxRequest(
      "/twitter/tweet/advanced_search",
      { q: "cats filter:videos", product: "Top", cursor: "" },
      "k",
    );
    expect(r.url.toString()).toBe(
      "https://api.getxapi.com/twitter/tweet/advanced_search?q=cats+filter%3Avideos&product=Top",
    );
    expect(r.headers).toEqual({ Authorization: "Bearer k" });
    expect(
      getxRequest("/twitter/user/tweets", { userName: "a", cursor: "c" }, "k").url.search,
    ).toBe("?userName=a&cursor=c");
  });
  it("reads GetXAPI tweets: video_url media and has_more paging", () => {
    const page = parseSearchPage({
      has_more: true,
      next_cursor: "n1",
      tweets: [
        {
          id: "123",
          text: "hi https://t.co/x1",
          createdAt: "Sun Jan 25 13:05:46 +0000 2026",
          likeCount: 5,
          viewCount: 50,
          author: { userName: "bob", name: "Bob", isBlueVerified: true },
          media: [
            {
              type: "video",
              url: "https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/a.jpg",
              video_url: "https://video.twimg.com/ext_tw_video/1/pu/vid/720x1280/a.mp4?tag=12",
            },
          ],
        },
      ],
    });
    expect(page.nextCursor).toBe("n1");
    expect(page.videos).toHaveLength(1);
    const v = page.videos[0]!;
    expect(v.video.url).toContain("video.twimg.com");
    expect(v.video.poster).toContain("pbs.twimg.com");
    expect(v.author.handle).toBe("bob");
    expect(v.stats.views).toBe(50);
  });
});

describe("GetXAPI retries", () => {
  it("waits as long as a 429 asks, within bounds", () => {
    expect(retryWaitMs(429, '{"error":"Please try again shortly.","retry_after":1}', 400)).toBe(
      1000,
    );
    expect(retryWaitMs(429, '{"retry_after":60}', 400)).toBe(5000);
    expect(retryWaitMs(429, "not json", 800)).toBe(800);
    expect(retryWaitMs(502, "", 400)).toBe(400);
  });
  it("doesn't retry errors that won't change", () => {
    expect(retryWaitMs(400, "", 400)).toBeNull();
    expect(retryWaitMs(401, "", 400)).toBeNull();
    expect(retryWaitMs(402, "", 400)).toBeNull();
  });
});

describe("daily harvest", () => {
  it("searches popular, sensitive, original native videos", () => {
    const q = harvestQuery("funny")!;
    expect(q).toContain("funny filter:native_video min_faves:300");
    expect(q).toContain("-filter:replies -filter:retweets -filter:safe");
    expect(harvestQuery("Christmas Day")).toMatch(/^"Christmas Day" /);
    expect(harvestQuery('  "()" ')).toBeNull();
  });
  it("plans terms first, then accounts, without repeats", () => {
    const plan = harvestPlan(
      ["funny", "Funny", "Elon Musk"],
      ["NASA", "nasa", "bad handle!", "SpaceX"],
      1,
    );
    expect(plan).toEqual(["q:funny", "q:Elon Musk", "u:NASA"]);
  });
});

describe("creator profiles", () => {
  const info = (data: Record<string, unknown>) => ({ status: "success", msg: "success", data });
  it("reads a GetXAPI profile: bio, bigger picture, own link, followers", () => {
    const p = parseUserInfo(
      info({
        userName: "NASA",
        name: "NASA",
        description: "Explore the universe\nand beyond",
        profilePicture: "https://pbs.twimg.com/profile_images/1/a_normal.jpg",
        url: "https://t.co/abc",
        entities: { url: { urls: [{ expanded_url: "https://www.nasa.gov/" }] } },
        followers: 89000000,
        isBlueVerified: true,
      }),
      "nasa",
    )!;
    expect(p.handle).toBe("NASA");
    expect(p.bio).toBe("Explore the universe and beyond");
    expect(p.avatar).toBe("https://pbs.twimg.com/profile_images/1/a_400x400.jpg");
    expect(p.website).toBe("https://www.nasa.gov/");
    expect(p.followers).toBe(89000000);
    expect(p.verified).toBe(true);
  });
  it("drops X links, other accounts and gone accounts", () => {
    expect(parseUserInfo(info({ userName: "a", url: "https://x.com/a" }), "a")!.website).toBeNull();
    expect(parseUserInfo(info({ userName: "someoneelse" }), "a")).toBeNull();
    expect(parseUserInfo(info({ unavailable: true }), "a")).toBeNull();
    expect(parseUserInfo(null, "a")).toBeNull();
  });
  it("finds a creator's main topics", () => {
    // The 18+ build's categories.
    const vids = [{ tags: ["lingerie", "selfie"] }, { tags: ["lingerie", "pov"] }, { tags: [] }];
    expect(creatorTopics(vids)).toEqual(["lingerie", "pov"]);
  });
});

describe("creator discovery (18+ build)", () => {
  it("searches for video posts linking a creator platform", () => {
    expect(discoveryQuery("onlyfans.com")).toBe(
      "url:onlyfans.com filter:native_video min_faves:20 -filter:replies -filter:retweets",
    );
    expect(discoveryQuery("bad site")).toBeNull();
    // Link pages and short links count only next to explicit words.
    expect(discoveryQuery("linktr.ee")).toMatch(/^\(nsfw OR porn .*\) url:linktr\.ee /);
    expect(discoveryQuery("bit.ly")).toContain("url:bit.ly");
  });
});

describe("creator vetting (18+ build)", () => {
  const year = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const p = (over: Partial<Parameters<typeof vetCreator>[0]> = {}) => ({
    handle: "jane",
    name: "Jane",
    bio: "Creator. New sets every week",
    avatar: null,
    banner: null,
    website: "https://onlyfans.com/jane",
    followers: 50_000,
    verified: false,
    joined: year,
    ...over,
  });
  it("approves creators linking a platform that ID-checks them", () => {
    expect(vetCreator(p()).ok).toBe(true);
    expect(vetCreator(p({ website: null, bio: "fansly.com/jane 🔥" })).ok).toBe(true);
    expect(vetCreator(p({ website: "https://linktr.ee/jane", bio: "my OnlyFans below" })).ok).toBe(
      true,
    );
  });
  it("approves small and new adult accounts, without a platform link", () => {
    expect(vetCreator(p({ followers: 500 })).ok).toBe(true);
    expect(vetCreator(p({ joined: new Date().toISOString() })).ok).toBe(true);
    expect(vetCreator(p({ website: null, bio: "NSFW 🔞 new clips daily-ish" }))).toEqual({
      ok: true,
      note: "adult words in profile",
    });
    expect(
      vetCreator(p({ website: null, followers: 300, bio: "spicy content, link below" })).ok,
    ).toBe(true);
  });
  it("turns away accounts with no sign of adult content", () => {
    expect(vetCreator(p({ website: null })).ok).toBe(false);
    expect(vetCreator(p({ website: "https://linktr.ee/jane", bio: "links" })).ok).toBe(false);
    // Discovery also catches sports, news and film accounts: none of them belong here.
    expect(
      vetCreator(
        p({
          handle: "barstoolsports",
          name: "Barstool Sports",
          bio: "Viva La Stool",
          website: "http://barstoolsports.com/",
        }),
      ).ok,
    ).toBe(false);
    const sports = { website: "https://linktr.ee/thatsgoodsports" };
    expect(vetCreator(p({ ...sports, bio: "news in the form of comedy" })).ok).toBe(false);
    expect(vetCreator(p({ ...sports, bio: "new sets on my OF" })).ok).toBe(true);
  });
  it("turns away leak and repost accounts", () => {
    expect(vetCreator(p({ name: "OF Leaks Daily" })).ok).toBe(false);
    expect(vetCreator(p({ bio: "best compilations, dm for removal" })).ok).toBe(false);
    expect(vetCreator(p({ bio: "free onlyfans content" })).ok).toBe(false);
  });
  it("turns away anything suggesting minors or non-consent", () => {
    expect(vetCreator(p({ bio: "teen model" })).ok).toBe(false);
    expect(vetCreator(p({ bio: "17 yo" })).ok).toBe(false);
    expect(vetCreator(p({ name: "Hidden cam clips" })).ok).toBe(false);
    expect(vetCreator(p({ bio: "18+ only, eighteen and over" })).ok).toBe(true);
  });
});

describe("trans tag", () => {
  it("reads it from captions, whole words only", () => {
    expect(captionTags("New clip 🔥 #tgirl #trans")).toEqual(["trans"]);
    expect(captionTags("TS girl next door")).toEqual(["trans"]);
    expect(captionTags("Ladyboy fun")).toEqual(["trans"]);
    expect(captionTags("transparent lingerie try on")).toEqual([]);
    expect(captionTags("transatlantic flight")).toEqual([]);
    expect(captionTags(null)).toEqual([]);
  });
  it("is hidden by Straight, Gay and Lesbian, never by All", () => {
    for (const p of ["straight", "gay", "lesbian"] as const)
      expect(pairingHides(p)).toContain("trans");
    expect(pairingHides("all")).toEqual([]);
  });
});

describe("gay scenes under Straight", () => {
  it("tags gay and femboy captions", () => {
    expect(captionTags("FEMBOYS MAKE YOU GAY PT2 #Femboy")).toEqual(["pair-mm", "femboy"]);
    expect(captionTags("twink gets it #gay")).toEqual(["pair-mm"]);
    expect(captionTags("Come play with me daddy")).toEqual([]);
  });
  it("keeps femboy videos off Straight and Lesbian only", () => {
    expect(pairingHides("straight")).toContain("femboy");
    expect(pairingHides("lesbian")).toContain("femboy");
    expect(pairingHides("gay")).not.toContain("femboy");
  });
  it("takes a closer look at paired or nude scenes", () => {
    expect(needsPairCheck("mixed", ["pair-mf", "nude"])).toBe(true);
    expect(needsPairCheck("female", ["nude", "solo"])).toBe(true);
    expect(needsPairCheck("none", ["car"])).toBe(false);
    expect(needsPairCheck("female", ["bikini", "beach"])).toBe(false);
  });
  it("follows the closer look", () => {
    const look = { people: "mixed" as const, tags: ["pair-mf", "nude"], scene: [] };
    expect(applyPair(look, "mm")).toMatchObject({ people: "male", tags: ["nude", "pair-mm"] });
    expect(applyPair(look, "trans").tags).toEqual(["pair-mf", "nude", "trans"]);
    expect(applyPair(look, "unsure")).toBe(look);
    expect(parsePairAnswer('{"pair":"mm"}')).toBe("mm");
    expect(parsePairAnswer('{"pair":"x"}')).toBeNull();
    expect(parsePairAnswer("nope")).toBeNull();
  });
});

describe("full videos (Eporner)", () => {
  const raw = (over: Record<string, unknown> = {}) => ({
    id: "LVCZU3IqAOV",
    title: "Hot couple",
    keywords: "blowjob, brunette, pov",
    views: 10,
    length_sec: 600,
    length_min: "10:00",
    url: "https://www.eporner.com/video-LVCZU3IqAOV/hot-couple/",
    embed: "https://www.eporner.com/embed/LVCZU3IqAOV/",
    default_thumb: { src: "https://static-ca-cdn.eporner.com/thumbs/1_240.jpg" },
    added: "2026-11-17 21:41:44",
    ...over,
  });
  it("follows the pairing in the search", () => {
    expect(epornerSearchUrl("", "straight", "latest", 2)).toContain("gay=0");
    expect(epornerSearchUrl("", "straight", "latest", 2)).toContain("query=all");
    expect(epornerSearchUrl("bj", "gay", "latest", 1)).toContain("gay=2");
    expect(epornerSearchUrl("bj", "all", "latest", 1)).toContain("gay=1");
    expect(epornerSearchUrl("", "lesbian", "latest", 1)).toContain("query=lesbian");
    expect(parseEpornerOrder("nope")).toBe("most-popular");
  });
  it("keeps complete videos and drops any whose words may point to minors", () => {
    expect(toFullVideo(raw())).toMatchObject({ id: "LVCZU3IqAOV", length: "10:00" });
    expect(toFullVideo(raw({ keywords: "teen, blowjob" }))).toBeNull();
    expect(toFullVideo(raw({ keywords: "schoolgirl, asian" }))).toBeNull();
    // Adult role-play words are fine.
    expect(toFullVideo(raw({ keywords: "students, stepmom" }))).not.toBeNull();
    expect(toFullVideo(raw({ embed: "https://evil.example/embed/x" }))).toBeNull();
    expect(toFullVideo(null)).toBeNull();
  });
  it("keeps trans and gay videos off Straight", () => {
    const v = toFullVideo(raw({ keywords: "shemale, anal" }))!;
    expect(fullFitsPairing(v, "straight")).toBe(false);
    expect(fullFitsPairing(v, "all")).toBe(true);
    expect(fullFitsPairing(toFullVideo(raw())!, "straight")).toBe(true);
  });
});

describe("full videos: minor-themed titles", () => {
  it("drops daughter and babysitter themes, keeps step-family role-play", () => {
    const base = {
      id: "LVCZU3IqAOV",
      embed: "https://www.eporner.com/embed/LVCZU3IqAOV/",
      default_thumb: { src: "https://x.example/1.jpg" },
    };
    expect(toFullVideo({ ...base, title: "Knocked Up By My Daughters Friend" })).toBeNull();
    expect(toFullVideo({ ...base, title: "Stepsister caught" })).not.toBeNull();
    expect(toFullVideo({ ...base, title: "The babysitter" })).toBeNull();
    expect(toFullVideo({ ...base, title: "Deep throat compilation" })).not.toBeNull();
  });
});

describe("full videos: Pornhub", () => {
  const raw = {
    video_id: "6b0110af97471",
    title: "Couple on the beach",
    duration: "1:02:03",
    views: 2094877,
    url: "https://www.pornhub.com/view_video.php?viewkey=6b0110af97471",
    default_thumb: "https://pix-cdn.example/1.jpg",
    publish_date: "2024-05-01 12:00:00",
    segment: "straight",
    tags: [{ tag_name: "beach" }, { tag_name: "Beach" }],
    categories: [{ category: "Amateur" }],
    pornstars: [{ pornstar_name: "Jane Doe" }],
  };

  it("reads a webmaster API video", () => {
    const v = toPornhubVideo(raw)!;
    expect(v.id).toBe("ph-6b0110af97471");
    expect(v.source).toBe("pornhub");
    expect(v.embed).toBe("https://www.pornhub.com/embed/6b0110af97471");
    expect(v.lengthSec).toBe(3723);
    expect(v.keywords).toEqual(["Amateur", "beach", "Jane Doe"]);
  });

  it("drops malformed and minor-themed videos", () => {
    expect(toPornhubVideo({ ...raw, video_id: "../x" })).toBeNull();
    expect(toPornhubVideo({ ...raw, default_thumb: "http://x/1.jpg" })).toBeNull();
    for (const title of [
      "Teen stepsister caught",
      "Kirishima x Bakugou | My Hero Academia",
      "Hentai compilation",
      "Ngolok Binor Padahal Ada Anaknya",
      "Str8 Farmer Fucks The Town's GayBoy",
      "Schoolgirl uniform",
      "Babysitter caught",
    ])
      expect(toPornhubVideo({ ...raw, title }), title).toBeNull();
    // Adult role-play: step-family, students, teachers, "boy".
    for (const title of [
      "Fooling around with my Step- Sister",
      "Boyfriend's Hot Step-bro",
      "Stepson caught stepmom",
      "Moms Teach Sex",
      "Gay Boy Takes It",
      "College Sluts Bring Home Horny Classmate",
      "Lucky Student Gets Double Teamed By 2 Hot Busty Tutors",
      "MOMMY'S BOY - Stepmom Lauren Phillips",
    ])
      expect(toPornhubVideo({ ...raw, title }), title).not.toBeNull();
    expect(toPornhubVideo({ ...raw, title: "My boyfriend surprised me" })).not.toBeNull();
  });

  it("sorts gay and trans segments by pairing", () => {
    const gay = toPornhubVideo({ ...raw, segment: "gay" })!;
    const trans = toPornhubVideo({ ...raw, segment: "transgender" })!;
    const straight = toPornhubVideo(raw)!;
    expect(fullFitsPairing(gay, "straight")).toBe(false);
    expect(fullFitsPairing(gay, "gay")).toBe(true);
    expect(fullFitsPairing(straight, "gay")).toBe(false);
    expect(fullFitsPairing(trans, "straight")).toBe(false);
    expect(fullFitsPairing(trans, "all")).toBe(true);
    expect(fullFitsPairing({ ...gay, title: "10 Girls Having Shaking Orgasms" }, "gay")).toBe(
      false,
    );
    const les = toPornhubVideo({ ...raw, categories: [{ category: "Lesbian" }] })!;
    expect(fullFitsPairing(les, "lesbian")).toBe(true);
    expect(fullFitsPairing(straight, "lesbian")).toBe(false);
    expect(fullFitsPairing({ ...les, title: "Lesbian bestfriend first dick" }, "lesbian")).toBe(
      false,
    );
  });

  it("builds searches and tells ids apart", () => {
    const u = new URL(pornhubSearchUrl("blowjob", "lesbian", "top-weekly", 2));
    expect(u.searchParams.get("search")).toBe("blowjob lesbian");
    expect(u.searchParams.get("ordering")).toBe("mostviewed");
    expect(u.searchParams.get("period")).toBe("weekly");
    expect(new URL(pornhubSearchUrl("", "straight", "latest", 1)).searchParams.has("search")).toBe(
      false,
    );
    expect(fullIdParts("ph-6b0110af97471")).toEqual(["pornhub", "6b0110af97471"]);
    expect(fullIdParts("LVCZU3IqAOV")).toEqual(["eporner", "LVCZU3IqAOV"]);
    expect(fullIdParts("ph-../x")).toBeNull();
  });

  it("takes one from each source in turn", () => {
    const v = toPornhubVideo(raw)!;
    const a = [v];
    const b = [
      { ...v, id: "b1" },
      { ...v, id: "b2" },
    ];
    expect(interleaveFull(a, b).map((v) => v.id)).toEqual(["ph-6b0110af97471", "b1", "b2"]);
  });
});

describe("related full videos", () => {
  const fv = (id: string, title: string, keywords: string[], views = 1000) => ({
    id,
    source: "eporner" as const,
    title,
    keywords,
    views,
    lengthSec: 600,
    length: "10:00",
    thumb: "https://x/t.jpg",
    embed: "https://www.eporner.com/embed/" + id + "/",
    url: "https://www.eporner.com/video-" + id + "/",
    added: "2025-01-01 00:00:00",
  });
  const seed = fv("SEED1a", "Pregnant Asian milf sucks", [
    "asian",
    "pregnant",
    "big tits",
    "blowjob",
  ]);
  const seen = ["lactating", "blowjob", "big tits"];

  it("weights the source's first tags and what the AI saw most", () => {
    const t = relatedTerms(seed, seen);
    expect(t[0]).toEqual({ term: "lactating", weight: 1.6 });
    expect(t.find((x) => x.term === "blowjob")?.weight).toBeCloseTo(0.75);
    expect(t.find((x) => x.term === "asian")?.weight).toBe(1.5);
  });

  it("searches the title, the defining traits, and what the picture shows, each on its own", () => {
    expect(relatedQueries(seed, seen)).toEqual([
      "pregnant asian milf sucks",
      "asian pregnant big tits",
      "asian lactating blowjob",
    ]);
    const named = { ...seed, performers: ["connie perignon"] };
    expect(relatedQueries(named, seen)).toContain("connie perignon");
  });

  it("ranks the closest videos first, tilted by the viewer's taste", () => {
    const pool = [
      fv("POPx1a", "Blonde gets fucked", ["blonde", "doggystyle"], 9_000_000),
      fv("MATCH1", "Asian lactating wife blowjob", ["asian", "lactating", "blowjob", "big tits"]),
      fv("HALF1a", "Busty blowjob", ["blowjob", "big tits"]),
      seed,
    ];
    const ranked = rankRelated(seed, pool, relatedTerms(seed, seen), new Map());
    expect(ranked.map((v) => v.id)).toEqual(["MATCH1", "HALF1a", "POPx1a"]);
    // Taste reorders equally close matches (it never outweighs what the video shows).
    const close = [
      fv("BLND1a", "Asian blonde lactating blowjob", ["asian", "blonde", "lactating", "blowjob"]),
      fv("EBNY1a", "Asian redhead lactating blowjob", ["asian", "redhead", "lactating", "blowjob"]),
    ];
    const terms = relatedTerms(seed, seen);
    const likes = (w: string) => new Map([[`k:${w}`, 5]]);
    expect(rankRelated(seed, close, terms, likes("redhead")).map((v) => v.id)).toEqual([
      "EBNY1a",
      "BLND1a",
    ]);
    expect(rankRelated(seed, close, terms, likes("blonde")).map((v) => v.id)).toEqual([
      "BLND1a",
      "EBNY1a",
    ]);
  });

  it("leaves out another upload of the watched video and generic tags", () => {
    const copy = fv("COPY1a", "Pregnant Asian milf sucks", ["asian", "pregnant"]);
    expect(rankRelated(seed, [copy], relatedTerms(seed, seen), new Map())).toEqual([]);
    const amateur = fv("AMAT1a", "x", ["amateur", "asian", "pregnant"]);
    expect(relatedQueries(amateur, ["blowjob"])[0]).toBe("asian pregnant");
  });

  it("keeps what defines the watched video, and favours the same performer", () => {
    const asian = fv("ASIA1a", "Cheating Asian wife has a wet dream", [
      "asian",
      "cheating",
      "wife",
    ]);
    const pool = [
      fv("WHIT1a", "Cheating wife has a wet dream", ["cheating", "wife"], 30_000_000),
      fv("JAPN1a", "Japanese wife cheats", ["japanese", "cheating", "wife"]),
    ];
    expect(rankRelated(asian, pool, relatedTerms(asian, []), new Map())[0]?.id).toBe("JAPN1a");
    const star = { ...seed, performers: ["mia khalifa"] };
    const same = {
      ...fv("SAME1a", "Busty blowjob", ["blowjob", "asian", "pregnant"]),
      performers: ["mia khalifa"],
      lengthSec: 731,
    };
    const other = fv("OTHR1a", "Busty sloppy blowjob", [
      "blowjob",
      "asian",
      "pregnant",
      "big tits",
    ]);
    expect(rankRelated(star, [other, same], relatedTerms(star, []), new Map())[0]?.id).toBe(
      "SAME1a",
    );
  });

  it("counts a re-upload trimmed by a few seconds as the same scene", () => {
    const watched = {
      ...fv(
        "ph-ph5a7f1ba584481",
        "Playing a New Game With Hot Step Sister - Anastasia Knight - Family Therapy - Alex Adams",
        ["babe"],
      ),
      lengthSec: 1730,
      performers: ["anastasia knight", "alex adams"],
    };
    const trimmed = {
      ...fv(
        "ph-ph5c4d0c73ef2e2",
        "Playing a Game With Hot Step Sister - Anastasia Knight - Family Therapy",
        ["babe"],
      ),
      lengthSec: 1724,
      performers: ["anastasia knight", "alex adams"],
    };
    const nextEpisode = { ...trimmed, id: "ph-ph5c4d0c73ef2e3", lengthSec: 1380 };
    expect(sameScene(trimmed, watched)).toBe(true);
    expect(sameScene(nextEpisode, watched)).toBe(false);
  });

  it("leaves out the watched scene posted again under another title", () => {
    const watched = {
      ...fv("ph-ph5d9675e4798a0", "Brazzers - Dirty Masseur pounds thicc PAWG Lela Star", ["pawg"]),
      lengthSec: 643,
      performers: ["lela star"],
    };
    const again = {
      ...fv("ph-ph5e1a2b3c4d5e6", "Dirty Masseur Rips Lela Star's Pantyhose Open", ["pawg"]),
      lengthSec: 643,
    };
    const otherScene = { ...again, id: "ph-ph5f0000000000a", lengthSec: 700 };
    const sameLengthOtherStar = {
      ...fv("ph-ph5f0000000000b", "Brazzers - Sara Retali shows off her new skirt", ["pawg"]),
      lengthSec: 643,
      performers: ["sara retali"],
    };
    expect(sameScene(again, watched)).toBe(true);
    expect(sameScene(otherScene, watched)).toBe(false);
    expect(sameScene(sameLengthOtherStar, watched)).toBe(false);
    const ids = rankRelated(
      watched,
      [again, otherScene, sameLengthOtherStar],
      relatedTerms(watched, []),
      new Map(),
    ).map((v) => v.id);
    expect(ids).not.toContain(again.id);
    expect(ids).toEqual(expect.arrayContaining([otherScene.id, sameLengthOtherStar.id]));
    // Two picks that are one scene show once.
    const twice = rankRelated(
      fv("SEED1a", "Lela Star", []),
      [
        again,
        {
          ...again,
          id: "ph-ph5e1a2b3c4d5e7",
          title: "Ripped pantyhose massage",
          performers: ["lela star"],
        },
      ],
      [],
      new Map(),
    );
    expect(twice).toHaveLength(1);
  });

  it("tells the same thumbnail apart from a different one", () => {
    const w = 64;
    const h = 36;
    const scene = Array.from(
      { length: w * h },
      (_, i) => ((i % w) * 7 + Math.floor(i / w) * 3) % 256,
    );
    const nudged = scene.map((v, i) => (i % 97 === 0 ? 255 - v : v));
    const other = Array.from(
      { length: w * h },
      (_, i) => (Math.floor(i / w) * 11 + (i % w) * 2) % 256,
    );
    const hash = (g: number[]) => posterHashes(g, w, h);
    expect(samePicture(hash(scene), hash(nudged))).toBe(true);
    expect(samePicture(hash(scene), hash(other))).toBe(false);
    expect(samePicture(hash(scene), "::")).toBe(false);
    expect(samePicture(null, hash(scene))).toBe(false);
  });

  it("keeps solo male scenes off Straight", () => {
    const solo = fv("SOLO1a", "Hot guy jerks off in the shower", ["solo male", "masturbation"]);
    const twink = fv("TWNK1a", "Cute twink strokes his cock", ["amateur"]);
    const herSolo = fv("HERS1a", "Stunning babe plays with her toy", ["solo", "masturbation"]);
    const caught = fv("CAUG1a", "Stepmom catches stepson masturbating", ["milf", "blowjob"]);
    expect(fullFitsPairing(solo, "straight")).toBe(false);
    expect(fullFitsPairing(twink, "straight")).toBe(false);
    expect(fullFitsPairing(solo, "gay")).toBe(true);
    expect(fullFitsPairing(herSolo, "straight")).toBe(true);
    expect(fullFitsPairing(caught, "straight")).toBe(true);
  });

  it("leaves a video known only by its title and picture out of filtered lists", () => {
    const saved = { ...fv("SAVE1a", "Mystery scene", []), lengthSec: 0, length: "" };
    expect(fullFitsPairing(saved, "straight")).toBe(false);
    expect(fullFitsPairing(saved, "all")).toBe(true);
  });

  it("keeps lesbian scenes off Straight", () => {
    const lez = fv("LEZB1a", "LEZ BE BAD - Bikini Tanning", ["lesbian-interracial", "bikini"]);
    expect(fullFitsPairing(lez, "straight")).toBe(false);
    expect(fullFitsPairing(lez, "all")).toBe(true);
  });

  it("ranks group scenes below scenes of two, and keeps bisexual scenes off Straight", () => {
    const two = fv("TWO1aa", "Couple anal", ["anal", "big ass"]);
    const pool = [
      fv("GRP1aa", "Hot 3some anal", ["anal", "big ass", "3some"], 9_000_000),
      fv("PAIR1a", "Anal with her boyfriend", ["anal", "big ass"]),
    ];
    expect(rankRelated(two, pool, relatedTerms(two, []), new Map()).map((v) => v.id)).toEqual([
      "PAIR1a",
      "GRP1aa",
    ]);
    expect(fullFitsPairing(fv("BI1aaa", "Couple with bisex guys", ["anal"]), "straight")).toBe(
      false,
    );
    expect(fullFitsPairing(fv("BI1aaa", "Couple with bisex guys", ["anal"]), "all")).toBe(true);
  });

  it("takes full-video ids in events, not other text", () => {
    expect(isFullId("ph-6123abc")).toBe(true);
    expect(isFullId("GCaO93J3CbE")).toBe(true);
    expect(isFullId("1999999999999999999")).toBe(false);
    const ev = parseEvents([
      { kind: "watch", id: "GCaO93J3CbE", value: 1 },
      { kind: "watch", id: "bad id!", value: 1 },
    ]);
    expect(ev.map((e) => e.id)).toEqual(["GCaO93J3CbE"]);
  });
});

describe("full video shape", () => {
  it("reads the real shape from an Eporner embed page", async () => {
    const { embedRatio, isWidescreen } = await import("../../backend/twitpic-api/parse");
    expect(embedRatio('{"@type":"VideoObject","width": "540","height": "540"}')).toBe(1);
    expect(embedRatio('"width": "1080", "height": "1920"')).toBe(0.563);
    expect(embedRatio('"width":1280,"height":720')).toBeCloseTo(1.778);
    expect(embedRatio("<html>no data</html>")).toBeNull();
    expect(embedRatio('"width": "5000", "height": "100"')).toBeNull();
    expect(isWidescreen(1.778)).toBe(true);
    expect(isWidescreen(1)).toBe(false);
    expect(isWidescreen(0.563)).toBe(false);
  });
});

describe("padded thumbnails", () => {
  it("tells black side bars from a picture that fills the frame", async () => {
    const { hasSideBars } = await import("../../backend/twitpic-api/parse");
    const w = 64;
    const h = 36;
    const pic = (bars: boolean) => {
      const d = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const v = bars && (x < 20 || x > 43) ? 0 : 150;
          d[i] = d[i + 1] = d[i + 2] = v;
          d[i + 3] = 255;
        }
      return d;
    };
    expect(hasSideBars(pic(true), w, h)).toBe(true);
    expect(hasSideBars(pic(false), w, h)).toBe(false);
  });
});

describe("panic cover", () => {
  it("picks a city and unit from the time zone", async () => {
    const { coverCity } = await import("../../backend/twitpic-api/parse");
    expect(coverCity("America/Chicago")).toMatchObject({ city: "Chicago", fahrenheit: true });
    expect(coverCity("Europe/Paris")).toMatchObject({ city: "Paris", fahrenheit: false });
    expect(coverCity("Mars/Base")).toMatchObject({ city: "London", fahrenheit: false });
    expect(coverCity(null).city).toBe("London");
  });

  it("works out sunrise and sunset", async () => {
    const { sunTimes } = await import("../../backend/twitpic-api/parse");
    // Los Angeles, Dec 27: MET Norway gives 06:57 and 16:51 (UTC-8).
    const t = sunTimes(34.0522, -118.2437, new Date("2026-12-27T20:00:00Z"))!;
    const min = (iso: string) => new Date(iso).getUTCHours() * 60 + new Date(iso).getUTCMinutes();
    expect(Math.abs(min(t.sunrise) - (14 * 60 + 57))).toBeLessThanOrEqual(3);
    expect(Math.abs(min(t.sunset) - (24 * 60 + 51 - 24 * 60))).toBeLessThanOrEqual(3);
    expect(sunTimes(78, 15, new Date("2026-12-27T12:00:00Z"))).toBeNull();
  });

  it("reads MET Norway's forecast", async () => {
    const { parseMetWeather, coverCity, weatherWords } =
      await import("../../backend/twitpic-api/parse");
    const step = (h: number, c: number, sym?: string) => ({
      time: `2026-12-23T${String(h).padStart(2, "0")}:00:00Z`,
      data: {
        instant: { details: { air_temperature: c } },
        ...(sym ? { next_1_hours: { summary: { symbol_code: sym } } } : {}),
      },
    });
    const raw = {
      properties: {
        timeseries: [step(0, 10, "partlycloudy_night"), step(1, 12), step(2, 5), step(3, 8)],
      },
    };
    const w = parseMetWeather(raw, coverCity("America/Chicago"))!;
    expect(w).toMatchObject({ city: "Chicago", unit: "F", temp: 50, high: 54, low: 41 });
    expect(w.symbol).toBe("partlycloudy");
    expect(w.condition).toBe("Partly cloudy");
    expect(w.hours).toHaveLength(3);
    expect(w.rain).toEqual({ amount: 0, unit: "in" });
    const full = parseMetWeather(
      {
        properties: {
          timeseries: [
            {
              time: "2026-12-27T22:00:00Z",
              data: {
                instant: {
                  details: {
                    air_temperature: 20,
                    apparent_air_temperature: 18,
                    wind_speed: 4,
                    wind_from_direction: 200,
                    relative_humidity: 32.4,
                    ultraviolet_index_clear_sky: 1.6,
                  },
                },
                next_1_hours: {
                  summary: { symbol_code: "rain" },
                  details: { precipitation_amount: 12.7 },
                },
              },
            },
            step(23, 19, "cloudy_night"),
          ],
        },
      },
      coverCity("America/Los_Angeles"),
    )!;
    expect(full).toMatchObject({
      feels: 64,
      wind: { speed: 9, unit: "mph", from: "S" },
      humidity: 32,
      uv: 2,
      rain: { amount: 0.5, unit: "in" },
    });
    expect(full.hours[0]?.symbol).toBe("cloudy");
    expect(parseMetWeather({}, coverCity("Europe/London"))).toBeNull();
    expect(weatherWords("lightrainshowers")).toBe("Light rain showers");
    expect(weatherWords("heavysnowandthunder")).toBe("Heavy snow and thunder");
  });

  it("reads Wikipedia's daily feed, keeping only each story's own picture", async () => {
    const { parseWikiFeed } = await import("../../backend/twitpic-api/parse");
    const n = parseWikiFeed({
      news: [
        {
          story: "<b>A quake</b> hits &amp; shakes.",
          links: [
            { normalizedtitle: "2026 quake" },
            { thumbnail: { source: "https://x/other.jpg" } },
          ],
        },
        {
          story: "<!--Dec 22-->A leader dies.",
          links: [{ normalizedtitle: "Leader", thumbnail: { source: "https://x/leader.jpg" } }],
        },
      ],
      tfa: { normalizedtitle: "Topic", extract: "About it." },
      onthisday: [{ year: 1990, text: "Something happened." }, { text: "no year" }],
      mostread: {
        articles: [
          { normalizedtitle: "Main Page" },
          {
            normalizedtitle: "A film",
            description: "2026 film",
            thumbnail: { source: "https://x/f.jpg" },
          },
        ],
      },
      image: {
        description: { text: "<i>A painting</i>" },
        thumbnail: { source: "https://x/p.jpg" },
      },
    });
    expect(n.stories[1]?.date).toBe("Dec 22");
    expect(n.stories[1]?.text).toBe("A leader dies.");
    expect(n.trending).toEqual([{ title: "A film", text: "2026 film", image: "https://x/f.jpg" }]);
    expect(n.picture).toEqual({ text: "A painting", image: "https://x/p.jpg" });
    expect(n.stories[0]).toEqual({ text: "A quake hits & shakes.", title: "2026 quake" });
    expect(n.stories[1]?.image).toBe("https://x/leader.jpg");
    expect(n.featured).toEqual({ title: "Topic", text: "About it." });
    expect(n.onThisDay).toEqual([{ year: 1990, text: "Something happened." }]);
    expect(parseWikiFeed(null)).toEqual({ stories: [], onThisDay: [] });
  });
});

describe("sortFull", () => {
  const v = (id: string, views: number, added: string, title: string, rating?: number) =>
    ({
      id,
      source: "eporner",
      title,
      keywords: [],
      views,
      lengthSec: 0,
      length: "",
      thumb: "",
      embed: "",
      url: "",
      added,
      ...(rating ? { rating } : {}),
    }) as FullVideo;
  const list = [
    v("a", 10, "2024-01-01 10:00:00", "deepthroat", 0.9),
    v("b", 500, "2026-01-01 10:00:00", "sloppy blowjob", 0.6),
    v("c", 90, "2025-06-01", "blowjob sloppy", 0.95),
  ];
  const ids = (o: Parameters<typeof sortFull>[1], q = "") =>
    sortFull(list, o, q)
      .map((x) => x.id)
      .join("");
  it("orders across both sources by what was asked", () => {
    expect(ids("most-popular")).toBe("bca");
    expect(ids("latest")).toBe("bca");
    expect(ids("top-rated")).toBe("cab");
    expect(ids("relevant", "sloppy blowjob")).toBe("bca");
    expect(ids("top-weekly")).toBe("abc");
  });
});

describe("finding a removed full video again", () => {
  it("knows the same title across sources", () => {
    expect(
      sameTitle(
        "I Drop to My Knees and Deepthroat a Big Black Cock in the Lot",
        "LETSDOEIT - I Drop To My Knees And Deepthroat A Big Black Cock In The Lot",
      ),
    ).toBe(true);
    expect(sameTitle("Sloppy blowjob in the car", "Sloppy blowjob on the beach at night")).toBe(
      false,
    );
  });
  it("searches a long title by its main words", () => {
    expect(titleQuery("I Drop to My Knees and Deepthroat a Big Black Cock in the Lot")).toBe(
      "drop knees deepthroat big black cock lot",
    );
  });
});

describe("categories", () => {
  it("are unique, link only to each other and say nothing about youth", async () => {
    const { CATEGORIES, categoryBySlug } = await import("../../backend/twitpic-api/parse");
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(70);
    expect(new Set(CATEGORIES.map((c) => c.slug)).size).toBe(CATEGORIES.length);
    for (const c of CATEGORIES) {
      for (const r of c.related) expect(categoryBySlug(r), `${c.slug} → ${r}`).not.toBeNull();
      expect(`${c.slug} ${c.name} ${c.q} ${c.match.join(" ")}`).not.toMatch(
        /teen|young|school|college|\bstep|petite|barely|novinha|teacher|frat|\b18\b/i,
      );
    }
  });

  it("label a full video from its title and tags, loose words only as whole tags", async () => {
    const { categoriesOf } = await import("../../backend/twitpic-api/parse");
    const v = {
      title: "Busty Japanese wife gets an oil massage",
      keywords: ["japanese", "big tits", "massage", "creampie"],
    };
    expect(categoriesOf(v)).toEqual(
      expect.arrayContaining(["japanese", "big-tits", "massage", "creampie"]),
    );
    // "live" and "party" inside a title don't make it a webcam or party video.
    expect(categoriesOf({ title: "She can't live without a party dress", keywords: [] })).toEqual(
      [],
    );
  });

  it("teach the taste and become For You searches", async () => {
    const { fullFeatures, queryFeatures, tasteTerms } =
      await import("../../backend/twitpic-api/parse");
    expect(queryFeatures("japanese massage")).toEqual(
      expect.arrayContaining(["g:japanese", "g:massage"]),
    );
    expect(fullFeatures({ title: "Ebony squirt", keywords: ["ebony"] } as never)).toEqual(
      expect.arrayContaining(["g:ebony", "g:squirt"]),
    );
    expect(tasteTerms(new Map([["g:big-tits", 3]]), 3)).toContain("big tits");
  });
});

describe("RedTube", () => {
  it("reads a listed video and builds its embed", async () => {
    const { toRedtubeVideo, fullIdParts, redtubeSearchUrl } =
      await import("../../backend/twitpic-api/parse");
    const v = toRedtubeVideo({
      video: {
        duration: "15:24",
        views: 546882,
        video_id: "263784531",
        rating: "96.8992",
        title: "Female Boss wanted to fire Employee",
        default_thumb: "https://ei-ph.rdtcdn.com/videos/202409/26/458314441/original/0.jpg",
        publish_date: "2026-08-05 13:05:48",
        tags: [{ tag_name: "skirt" }, { tag_name: "big boobs" }],
      },
    });
    expect(v?.id).toBe("rt-263784531");
    expect(v?.embed).toBe("https://embed.redtube.com/?id=263784531");
    expect(v?.lengthSec).toBe(924);
    expect(v?.keywords).toEqual(["skirt", "big boobs"]);
    expect(fullIdParts("rt-263784531")).toEqual(["redtube", "263784531"]);
    expect(fullIdParts("rt-abc")).toBeNull();
    expect(redtubeSearchUrl("milf", "straight", "latest", 2)).toContain("ordering=newest");
  });
  it("leaves out videos whose words point to minors", async () => {
    const { toRedtubeVideo } = await import("../../backend/twitpic-api/parse");
    expect(
      toRedtubeVideo({
        video_id: "1234",
        title: "teen first time",
        default_thumb: "https://ei-ph.rdtcdn.com/a.jpg",
      }),
    ).toBeNull();
  });
});

describe("related for a video whose source lists no performers", () => {
  const fv = (id: string, title: string, keywords: string[]) => ({
    id,
    source: "eporner" as const,
    title,
    keywords,
    views: 1000,
    lengthSec: 600,
    length: "10:00",
    thumb: "https://x/t.jpg",
    embed: "https://www.eporner.com/embed/" + id + "/",
    url: "https://www.eporner.com/video-" + id + "/",
    added: "2025-01-01 00:00:00",
  });
  it("finds the performer in the title and puts her videos first", () => {
    const seed = {
      ...fv("28ZeZh8VI3U", "Asian Nymphomaniac Yasmina Khan", ["homemade", "asian"]),
      lengthSec: 837,
    };
    const hers = [
      { ...fv("rt-1", "Yasmina Khan squirts like crazy", ["big boobs"]), lengthSec: 1304 },
      { ...fv("rt-2", "Danny D Fills up YASMINA KHAN", ["pov"]), lengthSec: 1033 },
    ];
    const other = { ...fv("rt-3", "Petite Asian With Big Titties", ["asian"]), lengthSec: 658 };
    const names = namesFromTitle(seed.title, [...hers, other], seed.id);
    expect(names).toEqual(["yasmina khan"]);
    const ids = rankRelated({ ...seed, performers: names }, [other, ...hers], [], new Map()).map(
      (v) => v.id,
    );
    expect(ids.slice(0, 2).sort()).toEqual(["rt-1", "rt-2"]);
  });

  it("puts compilations first for a compilation, its series' own first of all", () => {
    const seed = {
      ...fv("db-seed", "Dancing Bear Facial Compilation", ["facial", "compilation"]),
      lengthSec: 1351,
    };
    const seriesComp = {
      ...fv("db-1", "Dancing Bear Cumshot Compilation", ["facial"]),
      lengthSec: 900,
    };
    const series = {
      ...fv("db-2", "DANCING BEAR - Bachelorette Party", ["facial"]),
      lengthSec: 700,
    };
    const otherComp = { ...fv("c-1", "Best Facial Compilation Ever", ["facial"]), lengthSec: 1500 };
    const scene = { ...fv("s-1", "Hot facial in the kitchen", ["facial"]), lengthSec: 600 };
    const names = namesFromTitle(seed.title, [seriesComp, series, otherComp, scene], seed.id);
    expect(names).toEqual(["dancing bear"]);
    const ids = rankRelated(
      { ...seed, performers: names },
      [scene, otherComp, series, seriesComp],
      [],
      new Map(),
    ).map((v) => v.id);
    expect(ids[0]).toBe("db-1");
    expect(ids.indexOf("s-1")).toBe(3);
  });
});

describe("rankByTags", () => {
  const g = (id: string, tags: string[], user = id, views = 10) => ({ id, tags, user, views });
  it("ranks by tags shared with the seed, never the seed, a few per poster", () => {
    const seed = { id: "s", tags: ["Violet Myers", "Booty", "Solo"] };
    const out = rankByTags(seed, [
      g("s", ["Violet Myers"]),
      g("a", ["Booty"]),
      g("b", ["Violet Myers", "Booty"]),
      g("c", ["Cats"]),
      g("d1", ["Booty"], "same"),
      g("d2", ["Booty"], "same"),
      g("d3", ["Booty"], "same"),
      g("d4", ["Booty"], "same"),
    ]).map((x) => x.id);
    expect(out[0]).toBe("b");
    expect(out).not.toContain("s");
    expect(out).not.toContain("c");
    expect(out.filter((id) => id.startsWith("d"))).toHaveLength(3);
  });
});
