import { useSyncExternalStore } from "react";

const PWA_QUERY = "(display-mode: standalone)";

const subscribe = (onChange) => {
  const mediaQuery = window.matchMedia(PWA_QUERY);

  mediaQuery.addEventListener("change", onChange);

  return () => {
    mediaQuery.removeEventListener("change", onChange);
  };
};

const getSnapshot = () => window.matchMedia(PWA_QUERY).matches;
const getServerSnapshot = () => false;

export default function useIsPWA() {
  return useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
}