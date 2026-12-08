/* eslint-disable react/prop-types */
import { useState } from "react";
import VideoCardPreview from "../../../../components/health-literacy/VideoCardPreview";
import { attachmentKind, GENERIC_ARTICLE_THUMBNAIL } from "../../../../utils/healthLiteracyMedia";
import Icon from "../../../../components/Icon";
import LoadingSkeleton from "../../../../components/LoadingSkeleton";
import { formatPhDate } from "../../../../utils/dateTimeHelpers";
import { getArticleSubtitle } from "../../../../utils/healthLiteracyWebsiteContent";
import {
  getContentDownloadCount,
  getContentLikeCount,
  getContentMediaSource,
  getContentViewCount,
  formatNumber,
} from "../healthLiteracyHelpers";

const ARTICLE_LIST_CLASSES = "hl-article-list flex w-full flex-col gap-[10px]";
const ARTICLE_CARD_CLASSES = "hl-content-card hl-article-card w-full rounded-[8px] border border-[#E5E5E5] bg-white p-[18px] text-left";

function ArticleListSkeleton() {
  return (
    <div role="status" className={ARTICLE_LIST_CLASSES}>
      <span className="sr-only">Loading articles...</span>
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} aria-hidden="true" className={ARTICLE_CARD_CLASSES}>
          <div className="hl-article-card-cover">
            <div className="absolute inset-0 animate-pulse bg-[#E4E7EB] motion-reduce:animate-none" />
          </div>
          <div className="hl-article-card-content animate-pulse motion-reduce:animate-none">
            <div className="hl-article-card-header">
              <div className="hl-content-card-heading">
                <div className="h-[22px] w-[70%] rounded-[6px] bg-[#E4E7EB]" />
                <div className="mt-[8px] h-[20px] w-[150px] max-w-full rounded-[6px] bg-[#E4E7EB]" />
              </div>
              <div className="hl-article-card-actions">
                <div className="h-[44px] w-[60px] rounded-[10px] bg-[#E4E7EB]" />
              </div>
            </div>
            <div className="mt-[6px] h-[14px] w-[45%] rounded-[6px] bg-[#E4E7EB]" />
            <div className="mt-[6px] h-[14px] w-[90%] rounded-[6px] bg-[#E4E7EB]" />
            <div className="mt-[14px] flex flex-wrap gap-[8px]">
              <div className="h-[28px] w-[130px] rounded-[6px] bg-[#E4E7EB]" />
            </div>
            <div className="hl-article-card-support">
              <div className="h-[14px] w-[150px] max-w-full rounded-[6px] bg-[#E4E7EB]" />
              <div className="ml-auto h-[14px] w-[70px] shrink-0 rounded-[6px] bg-[#E4E7EB]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ResourceListSkeleton({ contentType }) {
  return <div className="hl-resource-list-container"><div className="hl-resource-grid" role="status">
    <span className="sr-only">Loading {contentType.toLowerCase()}...</span>
    {Array.from({ length: 5 }, (_, index) => <div key={index} aria-hidden="true" className="hl-content-card hl-resource-card">
      <div className={`hl-resource-card-media${contentType === "Infographics" ? " hl-resource-card-media--infographic" : ""} animate-pulse bg-[#E4E7EB] motion-reduce:animate-none`} />
      <div className="hl-resource-card-body animate-pulse motion-reduce:animate-none">
        <div className="h-[40px] w-[85%] rounded-[6px] bg-[#E4E7EB]" />
        <div className="mt-[6px] h-[20px] w-[130px] max-w-full rounded-[6px] bg-[#E4E7EB]" />
        <div className={`hl-resource-card-footer${contentType === "Infographics" ? " hl-resource-card-footer--infographic" : ""}`}>
          <div className="h-[32px] w-[90px] rounded-[6px] bg-[#E4E7EB]" />
          <div className="flex justify-between gap-[10px]">
            {contentType === "Infographics" && <div className="h-[44px] w-[90px] rounded-[6px] bg-[#E4E7EB]" />}
            <div className="h-[44px] w-[60px] rounded-[6px] bg-[#E4E7EB]" />
          </div>
        </div>
      </div>
    </div>)}
  </div></div>;
}

export const ContentGrid = ({
  content,
  contentType,
  isLoading,
  onMediaClick,
  onEditClick,
  onShareClick,
  onDownloadClick,
}) => {
  if (isLoading) {
    if (contentType === "Articles") return <ArticleListSkeleton />;
    if (contentType === "Videos" || contentType === "Infographics") return <ResourceListSkeleton contentType={contentType} />;
    return (
      <div role="status" className="flex flex-col items-center justify-center rounded-[12px] border border-[#E5E5E5] bg-white p-[40px] text-center">
        <p className="text-[16px] font-medium text-gray-600">
          Loading {contentType.toLowerCase()}...
        </p>
      </div>
    );
  }

  if (content.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[12px] border border-[#E5E5E5] bg-white p-[40px] text-center">
        <Icon
          iconName="Search"
          height="48px"
          width="48px"
          fill="#D0D5DD"
          className="mb-[16px]"
        />
        <p className="mb-[8px] text-[16px] font-medium text-gray-600">
          No {contentType.toLowerCase()} found
        </p>
        <p className="text-[14px] text-gray-500">
          Try adjusting your search terms or create new content
        </p>
      </div>
    );
  }

  const grid = (
    <div
      className={
        contentType === "Articles"
          ? ARTICLE_LIST_CLASSES
          : "hl-resource-grid"
      }
    >
      {content.map((item) => (
        <ContentCard
          key={`${item.contentOrigin ?? "content"}-${item.id}`}
          item={item}
          onMediaClick={onMediaClick}
          onEditClick={onEditClick}
          onShareClick={onShareClick}
          onDownloadClick={onDownloadClick}
        />
      ))}
    </div>
  );
  return contentType === "Articles" ? grid : <div className="hl-resource-list-container">{grid}</div>;
};

const ContentCard = ({
  item,
  onMediaClick,
  onEditClick,
  onShareClick,
  onDownloadClick,
}) => {
  const media = item.media;
  const mediaType = media?.contentType ?? "";
  const mediaSource = getContentMediaSource(media) || (item.contentType === "Videos" ? item.mediaUrl : item.imageUrl) || "";
  const hasPreviewMedia = Boolean(mediaSource);
  const isArticle = item.contentType === "Articles";
  const isVideo = item.contentType === "Videos";
  const isInfographic = item.contentType === "Infographics";
  const canEdit =
    item.contentOrigin === "api" && (isArticle || isVideo || isInfographic);
  const MediaPreviewWrapper = hasPreviewMedia ? "button" : "div";

  if (isArticle) {
    return (
      <ArticleContentCard
        item={item}
        canEdit={canEdit}
        onEditClick={onEditClick}
        onMediaClick={onMediaClick}
      />
    );
  }

  if (isVideo || isInfographic) {
    return (
      <ResourceContentCard
        item={item}
        isVideo={isVideo}
        mediaType={mediaType}
        mediaSource={mediaSource}
        hasPreviewMedia={hasPreviewMedia}
        canEdit={canEdit}
        onMediaClick={onMediaClick}
        onEditClick={onEditClick}
        onDownloadClick={onDownloadClick}
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-[12px] border border-[#E5E5E5] bg-white transition-shadow hover:shadow-lg">
      <MediaPreviewWrapper
        type={hasPreviewMedia ? "button" : undefined}
        onClick={hasPreviewMedia ? () => onMediaClick(item) : undefined}
        className={`flex h-[180px] w-full items-center justify-center bg-gradient-to-br from-[#6A8EB5] to-[#78C6B2] ${
          hasPreviewMedia
            ? "cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#6A8EB5] focus:ring-offset-2"
            : ""
        }`}
        aria-label={hasPreviewMedia ? `Open ${item.title} media preview` : undefined}
      >
        {mediaSource && mediaType.startsWith("image/") ? (
          <img
            src={mediaSource}
            alt={item.title}
            className="h-full w-full object-cover"
          />
        ) : mediaSource && mediaType.startsWith("video/") ? (
          <video
            src={mediaSource}
            className="h-full w-full object-cover"
            muted
            playsInline
          />
        ) : (
          <Icon
            iconName="Image"
            height="64px"
            width="64px"
            fill="#FFFFFF"
            opacity="0.5"
          />
        )}
      </MediaPreviewWrapper>

      <div className="p-[16px]">
        <div className="mb-[8px] flex items-start justify-between gap-[12px]">
          <h3 className="line-clamp-2 text-[16px] font-semibold text-gray-800">
            {item.title}
          </h3>
          {canEdit && (
            <button
              type="button"
              onClick={() => onEditClick(item)}
              className="flex-shrink-0 rounded-[6px] border border-[#E5E5E5] px-[10px] py-[6px] text-[12px] font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#6A8EB5]"
            >
              Edit
            </button>
          )}
        </div>
        <p className="mb-[12px] h-[58px] overflow-y-auto pr-[4px] text-[13px] text-gray-600">
          {item.description}
        </p>

        {!isInfographic && (
          <div className="mb-[12px] flex flex-wrap gap-[6px]">
            {(item.tags ?? []).slice(0, 2).map((tag, index) => (
              <span
                key={index}
                className="inline-block rounded-[4px] bg-[#F5F5F5] px-[8px] py-[4px] text-[11px] font-medium text-gray-600"
              >
                {tag}
              </span>
            ))}
            {(item.tags ?? []).length > 2 && (
              <span className="inline-block rounded-[4px] bg-[#F5F5F5] px-[8px] py-[4px] text-[11px] font-medium text-gray-600">
                +{item.tags.length - 2}
              </span>
            )}
          </div>
        )}

        <div className="mb-[12px] flex flex-wrap items-center justify-between gap-[8px] rounded-[8px] bg-[#F8FAFC] px-[10px] py-[8px] text-[12px] font-medium text-gray-600">
          {(isArticle || isVideo) && (
            <span>Likes: {formatNumber(getContentLikeCount(item))}</span>
          )}
          {isInfographic && (
            <span>Downloads: {formatNumber(getContentDownloadCount(item))}</span>
          )}
          <div className="ml-auto flex flex-wrap gap-[6px]">
            {isArticle && (
              <button
                type="button"
                onClick={() => onShareClick(item)}
                className="inline-flex min-h-[30px] items-center justify-center gap-[6px] rounded-[6px] border border-[#D0D5DD] bg-white px-[9px] text-[12px] font-semibold text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#6A8EB5]"
              >
                <Icon
                  iconName="ArrowUpRight"
                  height="14px"
                  width="14px"
                  stroke="#344054"
                />
                <span>Share</span>
              </button>
            )}
            {isInfographic && (
              <button
                type="button"
                onClick={() => onDownloadClick(item)}
                disabled={!hasPreviewMedia}
                className="inline-flex min-h-[30px] items-center justify-center gap-[6px] rounded-[6px] border border-[#D0D5DD] bg-white px-[9px] text-[12px] font-semibold text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#6A8EB5] disabled:cursor-not-allowed disabled:text-gray-400"
              >
                <Icon
                  iconName="Download"
                  height="14px"
                  width="14px"
                  fill="#344054"
                />
                <span>Download</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-[4px] text-[12px] text-gray-500">
          {item.date && <span>Date: {item.date}</span>}
          {item.duration && <span>Duration: {item.duration}</span>}
          {item.contentOrigin === "api" && (
            <span>
              Publish:{" "}
              {[
                item.publishToMobile ? "Mobile" : null,
                item.publishToWebsite ? "Website" : null,
              ]
                .filter(Boolean)
                .join(", ") || "Not selected"}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

const PublicationBadge = ({ item }) => {
  // Explicit unpublishing and archival override channel flags, including on legacy records.
  const canPublish = !item.isArchived && item.isPublished !== false;
  const destinations = canPublish ? [
    item.publishToWebsite === true ? "Website" : null,
    item.publishToMobile === true ? "Mobile" : null,
  ].filter(Boolean) : [];

  return <span className={`hl-publication-badge${destinations.length ? " is-published" : ""}`}>
    {destinations.length ? `Published · ${destinations.join(" & ")}` : "Draft"}
  </span>;
};

const ResourceContentCard = ({ item, isVideo, mediaType, mediaSource, hasPreviewMedia, canEdit, onMediaClick, onEditClick, onDownloadClick }) => (
  <div className="hl-content-card hl-resource-card">
    <button type="button" className="hl-resource-card-open" aria-label={`Open ${isVideo ? "video" : "infographic"}: ${item.title}`} aria-haspopup="dialog" onClick={() => onMediaClick(item)} />
    <div className={`hl-resource-card-media${isVideo ? "" : " hl-resource-card-media--infographic"}`}>
      {isVideo ? <VideoCardPreview src={mediaSource || item.mediaUrl} mime={mediaType}
        poster={getContentMediaSource(item.thumbnail) || item.imageUrl} title={item.title} onOpen={() => onMediaClick(item)} />
        : <ContentCardImage key={mediaSource} source={mediaSource || GENERIC_ARTICLE_THUMBNAIL} alt={item.title} label="Infographic" />}
    </div>
    <div className="hl-resource-card-body">
      <div className="hl-content-card-heading">
        <h3 className="line-clamp-2 min-h-[40px] text-[16px] font-semibold leading-[20px] text-gray-800">{item.title}</h3>
        <PublicationBadge item={item} />
      </div>
      <div className={`hl-resource-card-footer${isVideo ? "" : " hl-resource-card-footer--infographic"}`}>
        <p className="text-[12px] leading-[18px] text-gray-500">
          {isVideo && item.duration && <span className="block">Duration: {item.duration}</span>}
          <span className="block">{isVideo ? `Views: ${formatNumber(getContentViewCount(item))}` : `Downloads: ${formatNumber(getContentDownloadCount(item))}`}</span>
        </p>
        <div className="flex flex-1 items-center justify-between gap-[10px]">
          {!isVideo && <button type="button" className="prod-btn-base prod-btn-secondary relative z-[2] min-h-[44px]" disabled={!hasPreviewMedia} onClick={() => onDownloadClick(item)}>Download</button>}
          {canEdit && <button type="button" className="prod-btn-base prod-btn-secondary relative z-[2] ml-auto min-h-[44px] shrink-0" onClick={() => onEditClick(item)}>Edit</button>}
        </div>
      </div>
    </div>
  </div>
);

const ContentCardImage = ({ source, alt, label = "Article" }) => {
  const [useFallback, setUseFallback] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const src = useFallback ? GENERIC_ARTICLE_THUMBNAIL : source;

  if (unavailable) return <span role="status" className="flex h-full items-center justify-center p-[12px] text-sm text-gray-500">{label} image unavailable</span>;

  return <>
    {isLoading && <LoadingSkeleton className="absolute inset-0 h-full w-full !rounded-none" label={`Loading ${label.toLowerCase()} image...`} />}
    <img src={src} alt={useFallback ? "" : alt} style={{ opacity: isLoading ? 0 : 1 }}
      onLoad={() => setIsLoading(false)} onError={() => {
        if (src === GENERIC_ARTICLE_THUMBNAIL) {
          setUnavailable(true);
          setIsLoading(false);
        } else {
          setUseFallback(true);
          setIsLoading(true);
        }
      }} />
  </>;
};

const ArticleContentCard = ({ item, canEdit, onEditClick, onMediaClick }) => {
  const subtitle = getArticleSubtitle(item);
  const tags = item.tags ?? [];
  const galleryImage = item.galleryImages?.[0];
  const gallerySource = getContentMediaSource(galleryImage?.media);
  const mainSource = getContentMediaSource(item.media) || item.imageUrl;
  const imageSource = gallerySource ||
    (attachmentKind(mainSource, item.media?.contentType || "") === "image" ? mainSource : GENERIC_ARTICLE_THUMBNAIL);
  const imageAlt = gallerySource ? galleryImage.alt ?? item.title
    : imageSource === GENERIC_ARTICLE_THUMBNAIL ? "" : item.media?.alt ?? item.title;

  return (
    <div className={`${ARTICLE_CARD_CLASSES} relative isolate transition-shadow hover:shadow-sm`}>
      <button type="button" aria-label={`Open article: ${item.title}`} aria-haspopup="dialog"
        onClick={() => onMediaClick(item)}
        className="absolute inset-0 z-[1] cursor-pointer rounded-[8px] bg-transparent focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#32418C] focus-visible:outline-offset-[-3px]" />
      <div className="hl-article-card-cover">
        <ContentCardImage key={imageSource} source={imageSource} alt={imageAlt} />
      </div>
      <div className="hl-article-card-content">
        <div className="hl-article-card-header">
          <div className="hl-content-card-heading">
            <h3 className="text-left text-[18px] font-semibold leading-[26px] text-gray-800">
              {item.title}
            </h3>
            <PublicationBadge item={item} />
          </div>
          <div className="hl-article-card-actions">
            {canEdit && <button type="button" onClick={() => onEditClick(item)} className="prod-btn-base prod-btn-secondary relative z-[2] min-h-[44px]">Edit</button>}
          </div>
        </div>
        {item.organization && <p className="mt-[6px] text-left text-[13px] text-gray-500">
          Organization: {item.organization}
        </p>}
        {subtitle && <p className="mt-[6px] text-left text-[14px] leading-[20px] text-gray-500">
          {subtitle}
        </p>}
        {tags.length > 0 && (
          <div className="mt-[14px] flex flex-wrap items-center justify-start gap-[8px]">
            {tags.map((tag, index) => (
              <span
                key={`${tag}-${index}`}
                className="inline-flex min-h-[28px] items-center rounded-[6px] bg-[#16A34A] px-[10px] text-[12px] font-semibold text-white"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
        <div className="hl-article-card-support text-[13px] font-semibold text-gray-700">
          <span>{item.publishedDate ? `Published: ${formatPhDate(item.publishedDate)}` : "Not published"}</span>
          <span className="ml-auto shrink-0">Views: {formatNumber(getContentViewCount(item))}</span>
        </div>
      </div>
    </div>
  );
};
