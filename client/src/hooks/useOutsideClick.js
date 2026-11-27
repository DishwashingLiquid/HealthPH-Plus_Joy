import { useEffect, useRef } from "react";

export default function useOutsideClick(
    rootRef,
    onOutside,
    enabled = true,
) {
    const callbackRef = useRef(onOutside);

    useEffect(() => {
        callbackRef.current = onOutside;
    }, [onOutside]);

    useEffect(() => {
        if (!enabled) return;

        const handlePointerDown = (event) => {
            const root = rootRef.current;

            if (root && !root.contains(event.target)) {
                callbackRef.current(event);
            }
        };

        document.addEventListener("pointerdown", handlePointerDown);

        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
        };
    }, [rootRef, enabled]);
}