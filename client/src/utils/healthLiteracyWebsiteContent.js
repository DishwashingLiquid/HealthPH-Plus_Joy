import { slugify } from "./textHelpers";

export const WEBSITE_CONTENT_TYPE_LABELS = {
  articles: "Article",
  videos: "Video",
  infographics: "Infographic",
};

export const getDashboardContentSlug = (item) => {
  if (item?.legacyArticleSlug) return item.legacyArticleSlug;
  const titleSlug = slugify(item?.title) || "health-literacy-content";
  return `${titleSlug}-${item?.id}`;
};

export const getContentMediaSource = (media) => media?.url || "";

export const getStaticArticleImageSource = (article) =>
  article?.articleImage ? `/assets/articles/preview/${article.articleImage}` : "";

const getTrimmedUrl = (value) => String(value ?? "").trim();

export const getArticleSubtitle = (item) =>
  String(item?.shortPreview || "").trim() || String(item?.description || "").trim().slice(0, 75);

export const getArticleSortDate = (article) => {
  const date = new Date(article?.sortDate ?? article?.datePublished ?? article?.createdAt);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
};

export const formatContentDate = (value) => {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "2-digit",
    year: "numeric",
  }).format(date);
};

export const getResourceImageSource = (article) => {
  if (article?.contentOrigin === "api") {
    const uploadedMediaSource = getContentMediaSource(article.media);
    if (uploadedMediaSource) return uploadedMediaSource;

    if (article?.resourceType === "video") {
      return getTrimmedUrl(article.mediaUrl);
    }

    if (article?.resourceType === "infographic") {
      return getTrimmedUrl(article.imageUrl) || getTrimmedUrl(article.mediaUrl);
    }

    return getTrimmedUrl(article.imageUrl) || getTrimmedUrl(article.mediaUrl);
  }

  return getStaticArticleImageSource(article);
};

export const getResourcePosterSource = (article) =>
  getContentMediaSource(article?.thumbnail) || getTrimmedUrl(article?.imageUrl)
    || getContentMediaSource(article?.galleryImages?.[0]?.media);

export const getArticleGalleryImages = (article) => (article.galleryImages || []).map((entry) => ({
  id: entry.id || entry.filename,
  src: article.contentOrigin === "api" ? getContentMediaSource(entry.media)
    : `/assets/articles/gallery/${article.galleryFolder}/${entry.filename}`,
  filename: entry.media?.filename || entry.filename,
  alt: article.contentOrigin === "api" ? entry.alt || "" : entry.alt ?? entry.caption ?? "",
  caption: entry.caption || "",
}));

const getReadDuration = (text) => {
  const words = String(text ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return `${minutes} minute${minutes > 1 ? "s" : ""} read`;
};

export const normalizeStaticArticle = (article) => ({
  ...article,
  contentOrigin: "static",
  contentType: "articles",
  contentTypeLabel: "Article",
  resourceType: "article",
  sortDate: article.datePublished,
});

export const normalizeDashboardContent = (item) => {
  const contentType = item.contentType ?? "";
  const contentTypeLabel = WEBSITE_CONTENT_TYPE_LABELS[contentType] ?? "Content";
  const resourceType =
    contentType === "videos"
      ? "video"
      : contentType === "infographics"
      ? "infographic"
      : "article";

  return {
    ...item,
    contentOrigin: "api",
    contentType,
    contentTypeLabel,
    resourceType,
    articleTitle: item.title ?? "Untitled content",
    articleSlug: getDashboardContentSlug(item),
    datePublished: item.publishedDate ?? item.createdAt,
    articlePreview: resourceType === "article" ? getArticleSubtitle(item) : item.description || "",
    articleImage: "",
    articleImageCaption: item.title ?? "",
    articleBody: item.description ?? "",
    galleryImages: item.galleryImages || [],
    galleryFolder: "",
    readDuration: getReadDuration(item.description),
    sortDate: item.publishedDate ?? item.createdAt,
  };
};

export const normalizeWebsiteContent = (content = []) =>
  content.map(normalizeDashboardContent);

export const sortNewestFirst = (items) =>
  [...items].sort((a, b) => getArticleSortDate(b) - getArticleSortDate(a));
