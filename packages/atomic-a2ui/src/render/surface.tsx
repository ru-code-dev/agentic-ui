import { A2uiSurface } from "@a2ui/react/v0_9";
import type { A2uiClientAction, A2uiMessage } from "@a2ui/web_core/v0_9";
import {
  Component,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { updatedSurfaceIds } from "../validation/messages.ts";
import { A2UIStore, StoreContext, type AtomicSurface, type RenderStore } from "./store.tsx";
import { identityOf } from "../validation/store.ts";
import { asMessages, errorLines, noSurface } from "../validation/validate.ts";

/** What a click on a component sends: the A2UI client action (`name`, `surfaceId`, `sourceComponentId`, resolved `context`). */
export type A2UIAction = A2uiClientAction;

/**
 * Why a reply is not shown: `invalid` (it failed validation) or `render` (a component threw), with the error lines,
 * the reply's messages and, for a render failure, the surface that failed.
 */
export interface A2UIFailure {
  readonly kind: "invalid" | "render";
  readonly errors: string[];
  readonly data: readonly A2uiMessage[];
  readonly surfaceId?: string;
}

/** The props of `A2UISurface`. */
export interface A2UISurfaceProps {
  /** The host's id for the message (unique per A2UI part); identifies the reply exactly, see the README's message id. */
  readonly id?: string;
  /** The reply: plain A2UI v0.9 messages (one message or an array); any other value is an invalid reply, never a crash. */
  readonly data: unknown;
  /** Called with the action of a clicked component. */
  readonly onAction?: (action: A2UIAction) => void;
  /** Called once per failure of this reply. */
  readonly onError?: (failure: A2UIFailure) => void;
  /** What to show instead of the surface when the reply fails (nothing by default). */
  readonly fallback?: (failure: A2UIFailure) => ReactNode;
}

interface BoundaryProps {
  readonly onError: A2UISurfaceProps["onError"];
  readonly fallback: A2UISurfaceProps["fallback"];
  readonly data: readonly A2uiMessage[];
  readonly surfaceId: string;
  readonly version: number;
  readonly children: ReactNode;
}

interface BoundaryState {
  readonly errors: string[] | undefined;
  readonly version: number;
}

class Boundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { errors: undefined, version: this.props.version };

  static getDerivedStateFromError(error: unknown): Pick<BoundaryState, "errors"> {
    return { errors: errorLines(error) };
  }

  static getDerivedStateFromProps(
    props: BoundaryProps,
    state: BoundaryState,
  ): BoundaryState | null {
    return props.version === state.version ? null : { errors: undefined, version: props.version };
  }

  override componentDidCatch(error: Error): void {
    this.props.onError?.(this.failure(errorLines(error)));
  }

  override render(): ReactNode {
    const { errors } = this.state;
    return errors ? (this.props.fallback?.(this.failure(errors)) ?? null) : this.props.children;
  }

  private failure(errors: string[]): A2UIFailure {
    const { data, surfaceId } = this.props;
    return { kind: "render", errors, data, surfaceId };
  }
}

function SurfaceView({
  surface,
  onAction,
}: {
  readonly surface: AtomicSurface;
  readonly onAction: ((action: A2UIAction) => void) | undefined;
}) {
  const latest = useRef(onAction);
  latest.current = onAction;
  useEffect(() => {
    const subscription = surface.onAction.subscribe(
      ({ name, surfaceId, sourceComponentId, timestamp, context }) =>
        latest.current?.({ name, surfaceId, sourceComponentId, timestamp, context }),
    );
    return () => subscription.unsubscribe();
  }, [surface]);
  return <A2uiSurface surface={surface} />;
}

function Bound({
  store,
  id,
  data,
  onAction,
  onError,
  fallback,
}: { readonly store: RenderStore } & A2UISurfaceProps) {
  const latestError = useRef(onError);
  latestError.current = onError;
  const latestData = useRef(data);
  latestData.current = data;
  const failedKey = useRef<string>(undefined);
  const messages = useMemo(() => asMessages(data), [data]);
  const identity = useMemo(() => identityOf(data, id), [data, id]);
  const key = `${identity.key}\0${identity.content}`;
  const latestIdentity = useRef(identity);
  latestIdentity.current = identity;
  const [created, setCreated] = useState<readonly AtomicSurface[]>([]);
  const [invalid, setInvalid] = useState<A2UIFailure>();
  useEffect(() => {
    if (failedKey.current === key) return undefined;
    const data = latestData.current;
    const identity = latestIdentity.current;
    const show = (surfaces: readonly AtomicSurface[]) => {
      setInvalid(undefined);
      setCreated(surfaces);
    };
    const mine =
      store.claim(identity) ?? (store.apply(data, id).ok ? store.claim(identity) : undefined);
    if (mine !== undefined) {
      show(mine.created);
      return () => store.release(mine);
    }
    const verdict = store.check(data, id);
    const reply = asMessages(data);
    const gone = updatedSurfaceIds(reply).filter((id) => store.getSurface(id) === undefined);
    if (verdict.ok && gone.length === 0) {
      show([]);
      return undefined;
    }
    failedKey.current = key;
    const errors = verdict.ok ? gone.map(noSurface) : verdict.errors;
    const failure: A2UIFailure = { kind: "invalid", errors, data: reply };
    setInvalid(failure);
    latestError.current?.(failure);
    return undefined;
  }, [store, key, id]);
  useSyncExternalStore(store.subscribe, store.getRevision, store.getRevision);
  if (invalid) return fallback?.(invalid) ?? null;
  const surfaces = created.filter((surface) => store.getSurface(surface.id) === surface);
  return (
    <>
      {surfaces.map((surface) => (
        <Boundary
          key={surface.id}
          data={messages}
          surfaceId={surface.id}
          version={store.versionOf(surface.id)}
          onError={onError}
          fallback={fallback}
        >
          <SurfaceView surface={surface} onAction={onAction} />
        </Boundary>
      ))}
    </>
  );
}

/**
 * Renders one reply of the agent as A2UI surfaces. Never throws into the host: an invalid reply or a component
 * that throws shows `fallback(failure)` and calls `onError(failure)` once.
 *
 * Without an `<A2UIStore>` above it the surface keeps a store of its own; inside one a later reply with another id
 * updates an earlier surface by its `surfaceId`, and a reply seen again (a history re-render) is not applied twice.
 * An update of a surface that nothing created is a failure. The same `id` with other data is a failure too.
 * Inside an `<A2UIStore>` replies apply in the order their surfaces mount: render them oldest first and keep earlier
 * A2UI replies mounted.
 * @param props - see `A2UISurfaceProps`.
 * @returns the rendered surfaces, or the fallback.
 * @example
 * <A2UISurface id={`${message.id}/0`} data={message.data} onAction={send} fallback={() => <p>?</p>} />
 */
export function A2UISurface(props: A2UISurfaceProps) {
  const store = useContext(StoreContext);
  return store ? (
    <Bound store={store} {...props} />
  ) : (
    <A2UIStore>
      <A2UISurface {...props} />
    </A2UIStore>
  );
}
