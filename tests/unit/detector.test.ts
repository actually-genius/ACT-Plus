import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { classifyFrame } from "@/content/detector";

const FIXTURES_DIR = path.resolve(__dirname, "..", "fixtures");
const outerHtml = fs.readFileSync(path.join(FIXTURES_DIR, "outer.html"), "utf8");
const meetingHtml = fs.readFileSync(path.join(FIXTURES_DIR, "meeting.html"), "utf8");
const slideEmbedHtml = fs.readFileSync(path.join(FIXTURES_DIR, "slide-embed.html"), "utf8");

function makeFrameContext(
  html: string,
  url: string,
  options: { frameElement?: Element | null } = {}
): { doc: Document; win: Window } {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const parsedUrl = url === "about:blank" ? null : new URL(url);
  const locationMock = parsedUrl
    ? {
        href: parsedUrl.href,
        origin: parsedUrl.origin,
        hostname: parsedUrl.hostname,
        pathname: parsedUrl.pathname,
        search: parsedUrl.search,
      }
    : {
        href: "about:blank",
        origin: "null",
        hostname: "",
        pathname: "blank",
        search: "",
      };

  const win = {
    location: locationMock,
    frameElement: options.frameElement ?? null,
  } as unknown as Window;

  return { doc, win };
}

describe("Adobe Connect Frame Classifier (detector.ts)", () => {
  it("classifies meeting-client from URL (/common/meetinghtml) and meeting DOM fixture", () => {
    const ctx1 = makeFrameContext(
      meetingHtml,
      "https://connect.example.edu/common/meetinghtml/index.html?proto=true"
    );
    const result1 = classifyFrame(ctx1.doc, ctx1.win);
    expect(result1.isAdobeConnect).toBe(true);
    expect(result1.frameRole).toBe("meeting-client");
    expect(result1.origin).toBe("https://connect.example.edu");

    // Self-hosted domain where only meeting DOM markers are present
    const ctx2 = makeFrameContext(
      '<html><body><div id="container" class="spectrum"><div class="actionBar--abc123"></div></div></body></html>',
      "https://classroom.university.edu/room-42/"
    );
    const result2 = classifyFrame(ctx2.doc, ctx2.win);
    expect(result2.isAdobeConnect).toBe(true);
    expect(result2.frameRole).toBe("meeting-client");
  });

  it("classifies outer-launcher from outer.html fixture and launcher markers", () => {
    const ctx1 = makeFrameContext(outerHtml, "https://connect.example.edu/weekly-sync/?html-view=true");
    const result1 = classifyFrame(ctx1.doc, ctx1.win);
    expect(result1.isAdobeConnect).toBe(true);
    expect(result1.frameRole).toBe("outer-launcher");

    const ctx2 = makeFrameContext(
      '<html><head><title>Adobe Connect</title></head><body class="coral--light"><div>Launcher</div></body></html>',
      "https://selfhosted.example.org/system/get-player?urlPath=/sync/"
    );
    const result2 = classifyFrame(ctx2.doc, ctx2.win);
    expect(result2.isAdobeConnect).toBe(true);
    expect(result2.frameRole).toBe("outer-launcher");
  });

  it("classifies connect-central portal and /system/login pages", () => {
    const ctxPortal = makeFrameContext(
      `<html><body>
        <div id="gnWrapper"><nav id="globalnav"></nav><main id="pageContent">Meetings</main></div>
      </body></html>`,
      "https://meet.example.com/admin/home"
    );
    const resPortal = classifyFrame(ctxPortal.doc, ctxPortal.win);
    expect(resPortal.isAdobeConnect).toBe(true);
    expect(resPortal.frameRole).toBe("connect-central");

    const ctxLogin = makeFrameContext(
      `<html><head><title>Adobe Connect Central Login</title></head>
      <body><form action="/system/login"><input name="login" type="text" /></form></body></html>`,
      "https://meet.example.com/system/login"
    );
    const resLogin = classifyFrame(ctxLogin.doc, ctxLogin.win);
    expect(resLogin.isAdobeConnect).toBe(true);
    expect(resLogin.frameRole).toBe("connect-central");
  });

  it("skips unrelated sites, .pdf URLs, /ppt/ paths, .pptLoaderScreen--* iframes, and empty about:blank", () => {
    // 1. Unrelated site
    const ctxOther = makeFrameContext(
      "<html><head><title>Example News</title></head><body><main>Hello World</main></body></html>",
      "https://example.com/articles/tech"
    );
    expect(classifyFrame(ctxOther.doc, ctxOther.win).frameRole).toBe("skip");

    // 2. .pdf document
    const ctxPdf = makeFrameContext(
      "<html><body><embed type='application/pdf' /></body></html>",
      "https://connect.example.edu/content/slides/deck.pdf?download=false"
    );
    expect(classifyFrame(ctxPdf.doc, ctxPdf.win).frameRole).toBe("skip");

    // 3. /ppt/ converted presentation path
    const ctxPpt = makeFrameContext(slideEmbedHtml, "https://connect.example.edu/_a123/ppt/slide1.html");
    expect(classifyFrame(ctxPpt.doc, ctxPpt.win).frameRole).toBe("skip");

    // 4. Slide iframe hosted inside .pptLoaderScreen--*
    const parentCtx = makeFrameContext(
      meetingHtml,
      "https://connect.example.edu/common/meetinghtml/index.html"
    );
    const slideFrameEl = parentCtx.doc.querySelector<HTMLIFrameElement>(
      ".pptLoaderScreen--test1 iframe"
    )!;
    const childCtx = makeFrameContext(
      slideEmbedHtml,
      "https://connect.example.edu/content/slide-embed.html",
      { frameElement: slideFrameEl }
    );

    const resSlide = classifyFrame(childCtx.doc, childCtx.win);
    expect(resSlide.isAdobeConnect).toBe(false);
    expect(resSlide.frameRole).toBe("skip");

    // 5. Empty about:blank
    const ctxBlank = makeFrameContext("<html><body></body></html>", "about:blank");
    const resBlank = classifyFrame(ctxBlank.doc, ctxBlank.win);
    expect(resBlank.isAdobeConnect).toBe(false);
    expect(resBlank.frameRole).toBe("skip");
  });
});
