import { ArrowLeft, ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { PageBounds } from "../api/preview";
import type { TFunction } from "../i18n";
import type { SkillSearchResult } from "../types";

export interface PagePreviewState {
  result: SkillSearchResult;
  status: "loading" | "ready" | "error";
  error?: string;
}

interface SkillPagePreviewProps {
  state: PagePreviewState;
  t: TFunction;
  onLayout: (bounds: PageBounds) => void;
  onClose: () => void;
  onOpenExternal: () => void;
}

export function SkillPagePreview({
  state,
  t,
  onLayout,
  onClose,
  onOpenExternal,
}: SkillPagePreviewProps) {
  const bodyRef = useRef<HTMLDivElement>(null);

  // 子 webview 是原生层，尺寸只能由这块占位区域的几何决定。
  useLayoutEffect(() => {
    const element = bodyRef.current;
    if (!element) return;

    const report = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      onLayout({
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      });
    }

    report();
    const observer = new ResizeObserver(report);
    observer.observe(element);
    window.addEventListener("resize", report);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", report);
    };
  }, [onLayout]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <section className="page-preview" aria-label={t("search.previewPage")}>
      <header className="page-preview__head">
        <button
          className="icon-btn"
          type="button"
          onClick={onClose}
          aria-label={t("search.previewClose")}
          title={t("search.previewClose")}
        >
          <ArrowLeft size={15} />
        </button>
        <div className="page-preview__text">
          <span className="page-preview__title">{state.result.name}</span>
          <span className="page-preview__source mono">{state.result.source}</span>
        </div>
        <div className="page-preview__actions">
          {state.status === "loading" ? (
            <span className="page-preview__hint">
              <Loader2 size={12} className="spin" />
              {t("search.previewLoading")}
            </span>
          ) : null}
          {state.status === "error" ? (
            <span className="page-preview__hint">{t("search.previewError")}</span>
          ) : null}
          <button className="btn btn--secondary btn--sm" type="button" onClick={onOpenExternal}>
            <ExternalLink size={12} />
            {t("search.previewExternal")}
          </button>
        </div>
      </header>

      <div className="page-preview__body" ref={bodyRef}>
        {state.status === "error" ? (
          <div className="page-preview__placeholder">
            <div className="notice notice--warning">
              {t("search.previewError")}: {state.error ?? t("common.none")}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}