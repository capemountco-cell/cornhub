import { describe, expect, it } from "vitest";
import {
  epornerListIn,
  rankRelated,
  relatedTerms,
  sourcePageIn,
  type FullVideo,
} from "../../backend/twitpic-api/parse";
import { wikiImageIn } from "@/lib/twitpic/performer";

const epItem = (id: string, by: string) =>
  `<div class="mb hdy" data-id="1"><div class="mbimg"><a href="/video-${id}/x/"><img/></a></div>` +
  `<p class="mbstats"><span class="mb-uploader"><a href="/profile/${by}/" title="Uploader">${by}</a></span></p></div>`;

describe("source pages", () => {
  it("reads an Eporner watch page", () => {
    const html =
      `<li class="vit-uploader"><a href="/profile/Kepex67/" title="Uploader">kepex67</a></li>` +
      `<li class="vit-pornstar starw"><a href="/pornstar/london-river-bT464/" title="London River (Female)">London River</a></li>` +
      `<a href="/pornstar/riley-reid/">Riley Reid</a>` +
      `<div id="relateddiv"><p class="relatedtext">Videos related</p>${epItem("AAAAAA1", "kepex67")}${epItem("BBBBBB2", "other")}${epItem("AAAAAA1", "kepex67")}`;
    expect(sourcePageIn("eporner", html)).toEqual({
      performers: ["london river"],
      uploader: "kepex67",
      related: [
        { id: "AAAAAA1", uploader: "kepex67" },
        { id: "BBBBBB2", uploader: "other" },
      ],
    });
  });

  it("reads a Pornhub watch page, the channel as uploader", () => {
    const li = (k: string, ch: string) =>
      `<li class="pcVideoListItem" data-video-vkey="${k}"><div class="usernameWrap"> <a href="/channels/${ch}" class="bolded">x</a></div></li>`;
    const html =
      `<div class="pornstarsWrapper js-pornstarsWrapper"><p>Pornstars</p><a class="pstar-list-btn" data-type="pornstar" href="/pornstar/natasha-nice"> <img class="avatar" src="x" alt="avatar"> Natasha Nice <span></span></a></div>` +
      `<div class="userInfoBlock"><a href="/users/puretaboo"><img/></a><a href="/channels/pure-taboo">Pure Taboo</a></div>` +
      `<ul id="relatedVideosListing">${li("64b9ee860597e", "pure-taboo")}${li("674d6bbf567fc", "adulttime")}</ul>` +
      `<ul id="recommendedVideosListing">${li("660c119b45885", "vixen")}</ul>`;
    expect(sourcePageIn("pornhub", html)).toEqual({
      performers: ["natasha nice"],
      uploader: "pure-taboo",
      related: [
        { id: "ph-64b9ee860597e", uploader: "pure-taboo" },
        { id: "ph-674d6bbf567fc", uploader: "adulttime" },
      ],
    });
  });

  it("lists an Eporner profile's uploads", () => {
    expect(epornerListIn(epItem("CCCCCC3", "kepex67")).map((x) => x.id)).toEqual(["CCCCCC3"]);
  });
});

const v = (id: string, title: string, keywords: string[] = []): FullVideo => ({
  id,
  source: "eporner",
  title,
  keywords,
  views: 100_000,
  lengthSec: 600,
  length: "10:00",
  thumb: "",
  embed: "",
  url: "",
  added: "",
});

describe("ranking with the source's picks", () => {
  const seed = { ...v("seed", "Busty MILF Fucks Doctor", ["milf"]), performers: ["london river"] };
  const terms = relatedTerms(seed, []);
  it("puts the source's own pick and the performer's videos first", () => {
    const pool = [
      v("plain", "Hot MILF next door", ["milf"]),
      v("picked", "Stepmom seduces the plumber", ["milf"]),
      { ...v("star", "London River Naughty Games With My Stepmom", ["milf"]), lengthSec: 812 },
    ];
    const ids = rankRelated(seed, pool, terms, new Map(), 3, new Map([["picked", 2.5]])).map(
      (x) => x.id,
    );
    expect(ids[2]).toBe("plain");
    expect(ids.slice(0, 2).sort()).toEqual(["picked", "star"]);
  });
});

describe("Wikipedia portrait", () => {
  it("takes the article's lead photo, from Wikimedia only", () => {
    const src = "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/320px-X.jpg";
    expect(wikiImageIn({ query: { pages: { "1": { thumbnail: { source: src } } } } })).toBe(src);
    expect(
      wikiImageIn({
        query: { pages: { "1": { thumbnail: { source: "https://evil.example/x.jpg" } } } },
      }),
    ).toBeNull();
    expect(wikiImageIn({ query: { pages: { "-1": {} } } })).toBeNull();
  });
});
