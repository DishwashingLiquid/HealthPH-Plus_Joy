import "./App.css";
import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { ToastContainer } from "react-toastify";

import { authenticateUser, expireSession } from "./features/auth/authSlice";
import useSessionExpiry from "./hooks/useSessionExpiry";
import useModalNavigationLock from "./hooks/useModalNavigationLock";
import { clearSessionStorage, hasLiveSession } from "./utils/authSession";

import AuthLayout from "./layouts/AuthLayout";
import AdminLayout from "./layouts/AdminLayout";

import DashboardMiddleware from "./middlewares/DashboardMiddleware";
import AuthMiddleware from "./middlewares/AuthMiddleware";

import ArticlePage from "./pages/ArticlePage";

import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import ActivateAccount from "./pages/auth/ActivateAccount";

import AISurveillance from "./pages/admin/AISurveillance";
import NLPInsights from "./pages/admin/NLPInsights";
import MisinformationTracker from "./pages/admin/MisinformationTracker";
import ModelAccessToolkit from "./pages/admin/ModelAccessToolkit";
import UserManagement from "./pages/admin/UserManagement";
import Help from "./pages/admin/Help";
import Settings from "./pages/admin/Settings";
import EditEmail from "./pages/admin/EditEmail";
import EditPassword from "./pages/admin/EditPassword";

import PageNotFound from "./pages/error/PageNotFound";
import AccessDenied from "./pages/error/AccessDenied";

import HelmetTitle from "./components/HelmetTitle";

import useIsPWA from "./hooks/useIsPWA";
import Print from "./pages/Print";
import {
  ROLE_PAGES,
  hasRolePageAccess,
} from "./utils/rolePageAccess";

const Home = lazy(() => import("./pages/Home"));
const Login = lazy(() => import("./pages/auth/Login"));
const HealthLiteracyHub = lazy(() =>
  import("./pages/admin/healthLiteracyHub/HealthLiteracyHub")
);
const DiseaseWatchFeed = lazy(() =>
  import("./pages/admin/diseaseWatchFeed/DiseaseWatchFeed")
);
const SentimentPulseTool = lazy(() =>
  import("./pages/admin/sentimentPulseTool/SentimentPulseTool")
);

function App() {
  const user = useSelector((state) => state.auth.user);
  const canManageAccounts =
    user && (user.user_type === "SUPERADMIN" || user.role_label === "Admin");

  const dispatch = useDispatch();

  const [isLoading, setIsLoading] = useState(true);

  const isPWA = useIsPWA();
  useSessionExpiry();
  useModalNavigationLock();

  useEffect(() => {
    try {
      const auth = JSON.parse(localStorage.getItem("auth"));
      if (auth?.user && hasLiveSession()) {
        dispatch(authenticateUser(auth));
      } else if (auth) {
        clearSessionStorage();
        dispatch(expireSession());
      }
    } catch {
      clearSessionStorage();
      dispatch(expireSession());
    }
    setIsLoading(false);
  }, [dispatch]);

  const renderLazyRoute = (title, Component) => (
    <>
      <HelmetTitle title={title} />
      <Suspense fallback={<p>...</p>}>
        <Component />
      </Suspense>
    </>
  );

  const renderRolePage = (pageName, element) =>
    hasRolePageAccess(user, pageName) ? element : <AccessDenied />;

  return isLoading ? (
    <p>...</p>
  ) : (
    <>
      <Routes>
        <Route element={<AuthLayout />}>
          <Route path="/activate-account" element={<><HelmetTitle title="HealthPH+ | Activate Account" /><ActivateAccount /></>} />
        </Route>
        <Route path="/" element={<AuthMiddleware />}>
          <Route
            index
            element={
              !isPWA ? (
                renderLazyRoute("HealthPH", Home)
              ) : (
                <Navigate to="/login" />
              )
            }
          ></Route>
          <Route
            path="about-the-project"
            element={
              !isPWA ? (
                <Navigate to={{ pathname: "/", hash: "#about" }} replace />
              ) : (
                <Navigate to="/login" />
              )
            }
          ></Route>
          <Route
            path="articles"
            element={
              !isPWA ? (
                <Navigate to={{ pathname: "/", hash: "#articles" }} replace />
              ) : (
                <Navigate to="/login" />
              )
            }
          ></Route>
          <Route
            path="articles/:slug"
            element={
              !isPWA ? (
                <>
                  <HelmetTitle title="HealthPH | Article Page" />
                  <ArticlePage />
                </>
              ) : (
                <Navigate to="/login" />
              )
            }
          ></Route>
          <Route
            path="research-team"
            element={
              !isPWA ? (
                <Navigate to={{ pathname: "/", hash: "#research-team" }} replace />
              ) : (
                <Navigate to="/login" />
              )
            }
          ></Route>
          <Route
            path="contact-us"
            element={
              !isPWA ? (
                <Navigate to={{ pathname: "/", hash: "#contact" }} replace />
              ) : (
                <Navigate to="/login" />
              )
            }
          ></Route>
          <Route element={<AuthLayout />}>
            <Route
              path="login"
              element={
                renderLazyRoute("HealthPH | Sign In", Login)
              }
            ></Route>
            <Route
              path="forgot-password"
              element={
                <>
                  <HelmetTitle title="HealthPH | Forgot Password" />
                  <ForgotPassword />
                </>
              }
            ></Route>
            <Route
              path="reset-password/:token"
              element={
                <>
                  <HelmetTitle title="HealthPH | Reset Password" />
                  <ResetPassword />
                </>
              }
            ></Route>
          </Route>
        </Route>
        <Route element={<DashboardMiddleware />}>
          <Route path="/print" element={<Print />} />
          <Route path="/dashboard" element={<AdminLayout />}>
            <Route
              index
              element={renderRolePage(
                ROLE_PAGES.AI_SURVEILLANCE,
                <>
                  <HelmetTitle title="HealthPH | AI Surveillance" />
                  <AISurveillance />
                </>
              )}
            />
            <Route
              path="health-literacy-hub"
              element={renderRolePage(
                ROLE_PAGES.HEALTH_LITERACY_HUB,
                renderLazyRoute(
                  "HealthPH | Health Literacy Hub",
                  HealthLiteracyHub
                )
              )}
            />
            <Route
              path="NLP-insights"
              element={renderRolePage(
                ROLE_PAGES.NLP_INSIGHTS,
                <>
                  <HelmetTitle title="HealthPH | NLP Insights" />
                  <NLPInsights />
                </>
              )}
            />
            <Route
              path="disease-watch-feed"
              element={renderRolePage(
                ROLE_PAGES.DISEASE_WATCH_FEED,
                renderLazyRoute(
                  "HealthPH | Disease Watch Feed",
                  DiseaseWatchFeed
                )
              )}
            />
            <Route
              path="misinformation-tracker"
              element={renderRolePage(
                ROLE_PAGES.MISINFORMATION_TRACKER,
                <>
                  <HelmetTitle title="HealthPH | Misinformation Tracker" />
                  <MisinformationTracker />
                </>
              )}
            />
            <Route
              path="model-access-toolkit"
              element={renderRolePage(
                ROLE_PAGES.MODEL_ACCESS_TOOLKIT,
                <>
                  <HelmetTitle title="HealthPH | Model Access and Toolkit" />
                  <ModelAccessToolkit />
                </>
              )}
            />
            <Route
              path="sentiment-pulse"
              element={renderRolePage(
                ROLE_PAGES.SENTIMENT_PULSE_TOOL,
                renderLazyRoute(
                  "HealthPH | Sentiment Pulse Tool",
                  SentimentPulseTool
                )
              )}
            />
            {!isPWA && (
              <Route
                path="user-management"
                element={renderRolePage(
                  ROLE_PAGES.USER_MANAGEMENT,
                    <>
                      <HelmetTitle title="HealthPH | User Management" />
                      <UserManagement />
                    </>
                )}
              />
            )}
            {!isPWA && (
              <Route
                path="user-management/add-user"
                element={
                  canManageAccounts ? (
                    <Navigate to="/dashboard/user-management" replace />
                  ) : (
                    <Navigate to="/dashboard" />
                  )
                }
              />
            )}
            <Route
              path="help"
              element={
                <>
                  <HelmetTitle title="HealthPH | Help" />
                  <Help />
                </>
              }
            />
            <Route
              path="activity-logs"
              element={<Navigate to="/dashboard/user-management" replace />}
            />
            <Route
              path="settings"
              element={
                <>
                  <HelmetTitle title="HealthPH | Settings" />
                  <Settings />
                </>
              }
            />
            <Route
              path="settings/edit-email"
              element={
                <>
                  <HelmetTitle title="HealthPH | Edit Email" />
                  <EditEmail />
                </>
              }
            />
            <Route
              path="settings/edit-password"
              element={
                <>
                  <HelmetTitle title="HealthPH | Edit Password" />
                  <EditPassword />
                </>
              }
            />
            <Route
              path="*"
              element={
                <>
                  <HelmetTitle title="HealthPH | Page Not Found" />
                  <PageNotFound />
                </>
              }
            />
          </Route>
          {/* <Route path="/*" element={<AdminLayout />}>
            <Route
              path="*"
              element={
                <>
                  <HelmetTitle title="HealthPH | Page Not Found" />
                  <PageNotFound />
                </>
              }
            />
          </Route> */}
        </Route>
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>

      {/* TOAST CONTAINER */}
      <ToastContainer
        hideProgressBar
        pauseOnHover={false}
        autoClose={3000}
        className="snackbar-wrapper"
      />
    </>
  );
}

export default App;
