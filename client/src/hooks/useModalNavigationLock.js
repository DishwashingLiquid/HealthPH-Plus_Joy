import { useEffect } from "react";

export default function useModalNavigationLock() {
  useEffect(() => {
    const previous = new Map();
    const restore = () => {
      previous.forEach((inert, navigation) => { navigation.inert = inert; });
      previous.clear();
    };
    const update = () => {
      // Dropdowns may use role="dialog"; only actual modals lock navigation.
      const open = [...document.querySelectorAll('[data-app-modal], [aria-modal="true"], dialog[open]')]
        .some((modal) => !modal.closest("[hidden]"));
      if (!open) { restore(); return; }
      document.querySelectorAll("nav").forEach((navigation) => {
        if (!previous.has(navigation)) previous.set(navigation, navigation.inert);
        navigation.inert = true;
      });
    };
    const observer = new MutationObserver(update);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open", "aria-modal", "hidden", "data-app-modal"],
    });
    update();
    return () => { observer.disconnect(); restore(); };
  }, []);
}
