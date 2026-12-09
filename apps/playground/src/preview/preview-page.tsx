import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { layoutOf } from "../layout/use-layout.ts";
import type { ErrorSource } from "./channel.ts";
import { captureConsoleErrors } from "./console-capture.ts";
import { decodeMessagesHash } from "./hash.ts";
import { RenderBoundary } from "./render-boundary.tsx";
import { RuntimeSurfaces } from "./runtime-surfaces.tsx";
import { isStandalone, StandaloneErrors, StandaloneHint } from "./standalone-errors.tsx";
import { useChannel } from "./use-channel.ts";
import { usePreviewRuntime } from "./use-preview-runtime.ts";
import { newId } from "../lib/new-id.ts";
import { toAppPath } from "../app/base-path.ts";
import { previewDemoAt } from "../workspace/buffer-route.ts";
import { previewKit } from "./preview-url.ts";

const NO_LINK =
  "Здесь пока нечего показывать: откройте превью из Workspace (кнопка «Open in new tab»)";
const BROKEN_LINK = "Ссылка на превью повреждена или обрезана: откройте превью заново из Workspace";

/**
 * `/preview`: a document of its own where the kit named in its URL owns the page (its layout file around the
 * result). Shown in the device frame's iframe (Workspace and Agent page) and in "open in new tab"; driven by the
 * preview channel or the URL hash. Errors go to the page that owns the frame, never onto this one; only a lone
 * tab (no parent frame, no opener) has no owner and shows them itself, outside the kit's page file. A lone tab
 * whose share link is broken shows only that error: nothing the link did not carry is drawn on it; one opened
 * without a link says what to do until something is rendered into it. A demo's own URL (`/preview/examples/<file>`,
 * `/preview/components/<folder>`) draws the demo as the kit ships it, no link needed.
 */
export function PreviewPage() {
  const kit = useMemo(previewKit, []);
  const previewId = useMemo(() => newId(), []);
  const standalone = useMemo(isStandalone, []);
  // `/preview/examples/<file>` and `/preview/components/<folder>` render that demo of the kit directly.
  const demo = useMemo(() => previewDemoAt(kit, toAppPath(location.pathname)), [kit]);
  const withoutLink = useMemo(
    () => demo === undefined && location.hash.replace(/^#/, "") === "",
    [demo],
  );
  const brokenLink = useRef(false);
  const [failures, setFailures] = useState<readonly string[]>([]);
  const [state, setState] = useState<{
    messages: readonly unknown[] | undefined;
    revision: number;
  }>({ messages: demo?.messages, revision: 0 });

  const post = useChannel((message) => {
    if (brokenLink.current) return;
    if (message.type === "render") {
      setState({ messages: message.messages, revision: message.revision });
    }
    if (message.type === "reply") apply(message.messages);
    if (message.type === "applyDataModel") {
      apply([
        {
          version: "v0.9",
          updateDataModel: { surfaceId: message.surfaceId, path: "/", value: message.value },
        },
      ]);
    }
  });

  const show = useCallback(
    (message: string) => {
      if (standalone)
        setFailures((shown) => (shown.includes(message) ? shown : [...shown, message]));
    },
    [standalone],
  );

  const report = (source: ErrorSource, message: string) => {
    post({ type: "error", previewId, source, message });
    show(message);
  };

  const { runtime, runtimeRevision, apply } = usePreviewRuntime(
    kit,
    state.messages,
    state.revision,
    {
      onAction: (action, dataModel) => post({ type: "action", previewId, ...action, dataModel }),
      onDataModel: (surfaceId, value) => post({ type: "dataModel", previewId, surfaceId, value }),
      onError: report,
      onRendered: (revision) => post({ type: "rendered", previewId, revision }),
    },
  );

  useEffect(() => {
    // The returned function is the cleanup on purpose: it restores console.error.
    return captureConsoleErrors((message) =>
      post({ type: "error", previewId, source: "console", message }),
    );
  }, [post, previewId]);

  useEffect(() => {
    // A4-17: a broken share link (not base64, not deflate, truncated, not JSON) is reported on the page
    // and to the opener, which can still drive the preview ("hello"); a lone tab has no opener and, with no
    // content of its own, stays an error page.
    void decodeMessagesHash(location.hash)
      .then((fromHash) => {
        if (fromHash !== undefined) setState({ messages: fromHash, revision: 0 });
      })
      .then(() => post({ type: "hello", previewId }))
      .catch((failure: unknown) => {
        const reason = failure instanceof Error ? failure.message : String(failure);
        post({ type: "error", previewId, source: "runtime", message: `${BROKEN_LINK}: ${reason}` });
        show(BROKEN_LINK);
        if (standalone) brokenLink.current = true;
        else post({ type: "hello", previewId });
      });
  }, [post, previewId, show, standalone]);

  const { PreviewPage: Page } = layoutOf(kit);
  return (
    <>
      <StandaloneErrors messages={failures} />
      {standalone && withoutLink && state.messages === undefined ? (
        <StandaloneHint text={NO_LINK} />
      ) : null}
      <Page>
        <RenderBoundary key={runtimeRevision} onError={(message) => report("render", message)}>
          {runtime === undefined ? null : <RuntimeSurfaces runtime={runtime} />}
        </RenderBoundary>
      </Page>
    </>
  );
}
