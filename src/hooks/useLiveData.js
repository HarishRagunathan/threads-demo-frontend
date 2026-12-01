import { useEffect, useRef } from "react";
import { useData } from "./useData.js";

// Opt in only on screens that require live transaction summaries.
export function useLiveData(path) {
  const result = useData(path);
  const refresh = useRef(result.load);
  refresh.current = result.load;
  useEffect(() => {
    const update = () => {
      if (!document.hidden) refresh.current();
    };
    const timer = setInterval(update, 30000);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  return result;
}
