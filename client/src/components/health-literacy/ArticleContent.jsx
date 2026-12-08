/* eslint-disable react/prop-types */
import { useRef, useState } from "react";
import ArticleMedia from "../about-us/ArticleMedia";
import Icon from "../Icon";
import { attachmentKind } from "../../utils/healthLiteracyMedia";
import {
  formatContentDate,
  getArticleGalleryImages,
  getResourceImageSource,
} from "../../utils/healthLiteracyWebsiteContent";

function ArticleCarousel({ article, images, onImageOpen }) {
  const [index, setIndex] = useState(0);
  const pointer = useRef(null);
  const swiped = useRef(false);
  const selected = Math.min(index, images.length - 1);
  const image = images[selected];
  const caption = String(image.caption || "").trim();
  const move = (step) => setIndex((current) => (Math.min(current, images.length - 1) + step + images.length) % images.length);

  return <section className="hl-article-carousel" role="region" aria-roledescription="carousel" aria-label="Article images" tabIndex={images.length > 1 ? 0 : undefined}
    onKeyDown={(event) => {
      if (images.length < 2 || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    }}>
    <figure>
      <div className="hl-article-carousel-stage"
        onDragStart={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          swiped.current = false;
          pointer.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerCancel={() => { pointer.current = null; }}
        onPointerUp={(event) => {
          if (!pointer.current) return;
          const x = event.clientX - pointer.current.x;
          const y = event.clientY - pointer.current.y;
          pointer.current = null;
          if (images.length > 1 && Math.abs(x) > 50 && Math.abs(x) > Math.abs(y)) {
            swiped.current = true;
            move(x < 0 ? 1 : -1);
          }
        }}
        onClickCapture={(event) => {
          if (swiped.current) { event.preventDefault(); event.stopPropagation(); swiped.current = false; }
        }}>
        <ArticleMedia key={image.id || image.src} src={image.src} alt={image.alt || article.articleTitle}
          onPreviewClick={onImageOpen ? () => onImageOpen(images, selected) : undefined} />
        {images.length > 1 && <>
          <button type="button" className="hl-carousel-arrow hl-carousel-previous" aria-label="Previous image" onClick={() => move(-1)}>
            <Icon iconName="ArrowLeft" height="24px" width="24px" fill="currentColor" />
          </button>
          <button type="button" className="hl-carousel-arrow hl-carousel-next" aria-label="Next image" onClick={() => move(1)}>
            <Icon iconName="ArrowRight" height="24px" width="24px" fill="currentColor" />
          </button>
        </>}
      </div>
      <figcaption aria-live="polite" aria-atomic="true">
        {images.length > 1 && <span className="hl-carousel-count">{selected + 1} of {images.length}</span>}
        <span className={caption ? "" : "hl-caption-empty"}>{caption || "no caption"}</span>
      </figcaption>
    </figure>
  </section>;
}

export default function ArticleContent({ article, onImageOpen }) {
  const gallery = getArticleGalleryImages(article);
  const source = getResourceImageSource(article);
  const hasHero = attachmentKind(source, article.media?.contentType || "") === "image"
    && !gallery.some((image) => image.src === source);
  const images = [
    ...(hasHero ? [{ id: "main", src: source, alt: article.articleTitle,
      caption: article.contentOrigin === "api" ? article.media?.caption || "" : article.articleImageCaption || "" }] : []),
    ...gallery,
  ];

  return <article>
    <header className="hl-reading-header">
      <h1>{article.articleTitle}</h1>
      {article.shortPreview?.trim() && <p className="hl-description">{article.shortPreview.trim()}</p>}
      <p className="hl-meta">{[article.contentTypeLabel, article.readDuration, formatContentDate(article.datePublished)].filter(Boolean).join(" · ")}</p>
      {article.organization && <p className="hl-meta">Organization: {article.organization}</p>}
      {article.tags?.length > 0 && <p className="hl-meta">{article.tags.join(", ")}</p>}
    </header>
    {images.length > 0 && <ArticleCarousel key={article.id || article.articleSlug} article={article} images={images} onImageOpen={onImageOpen} />}
    <div className="hl-prose">{(article.articleBody || article.articlePreview || "").split("\n").filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
  </article>;
}
