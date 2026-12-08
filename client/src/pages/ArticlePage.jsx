import { Link, useLocation, useParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import "../assets/css/about.css";
import "../assets/css/health-literacy.css";
import HomeNavbar from "../components/HomeNavbar";
import HomeFooter from "../components/HomeFooter";
import { useFetchWebsiteHealthLiteracyContentQuery } from "../features/api/healthLiteracyHubSlice";
import { normalizeWebsiteContent, sortNewestFirst } from "../utils/healthLiteracyWebsiteContent";
import ArticleItem from "../components/about-us/ArticleItem";
import { ArticleMediaProvider } from "../components/about-us/ArticleMedia";
import MediaViewer from "../components/health-literacy/MediaViewers";
import ArticleContent from "../components/health-literacy/ArticleContent";
import PublicContentActions from "../components/health-literacy/PublicContentActions";
import usePublicContentView from "../components/health-literacy/usePublicContentView";

const ArticlePageContent = () => {
  const { slug } = useParams();
  const location = useLocation();
  const [preview, setPreview] = useState(null);
  const { data: websiteArticles = [], isFetching, isError, refetch } = useFetchWebsiteHealthLiteracyContentQuery("articles");
  const allArticles = useMemo(() => sortNewestFirst([
    ...normalizeWebsiteContent(websiteArticles),
  ]), [websiteArticles]);
  const article = allArticles.find((a) => a.articleSlug === slug);
  usePublicContentView(article, true, location.key);
  const latest = allArticles.filter((a) => a.articleSlug !== slug).slice(0, 4);
  useEffect(() => { window.scrollTo(0, 0); setPreview(null); }, [slug]);
  const back = <Link className="public-button" to="/articles" state={location.state}>Back to Article List</Link>;
  if (!article) return <div className="article-page-layout hl-reading public-buttons">
    <HomeNavbar background="solid" /><main className="hl-reading-surface">{back}
      <p role="status">{isFetching ? "Loading article…" : isError ? "Article could not be loaded." : "Article not found."}</p>
      {isError && <button type="button" className="public-button" onClick={refetch}>Retry article</button>}
    </main><HomeFooter /></div>;
  return <div className="article-page-layout hl-reading public-buttons">
    <HomeNavbar background="solid" />
    <main className="hl-reading-surface">
      {back}
      <ArticleContent article={article} onImageOpen={(images, index) => setPreview({ images, index })} />
      <PublicContentActions key={`actions-${article.articleSlug}`} article={article} />
      <section className="hl-latest" aria-labelledby="latest-articles-heading">
        <h2 id="latest-articles-heading">Latest Articles</h2>
        <div className="articles">{latest.map((item) => <ArticleItem article={item} key={item.articleSlug} />)}</div>
        <Link className="public-button" to="/articles">See All Articles</Link>
      </section>
    </main>
    <HomeFooter />
    {preview && <MediaViewer article={article} trackView={false} images={preview.images} initialIndex={preview.index} onClose={() => setPreview(null)} />}
  </div>;
};
const ArticlePage = () => <ArticleMediaProvider><ArticlePageContent /></ArticleMediaProvider>;
export default ArticlePage;
