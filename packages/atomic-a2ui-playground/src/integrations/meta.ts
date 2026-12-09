import type { ScriptOptions } from "@agentic-ui/kit-settings";

const LIVE = "Live: наш агент-сервер по api/ рядом со страницей (pnpm dev: прокси /api).";
const PROVIDER =
  "atomic-a2ui не требует провайдера: компоненты рисуются inline-стилями; провайдер UI-кита хоста (если он есть) оборачивает всё приложение, а не сообщения — здесь это место в контейнере чата, packages/atomic-a2ui-playground/src/light-provider.tsx.";

export interface IntegrationMeta {
  readonly kind: "host-chat";
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly live: string;
  readonly file: string;
  readonly scriptOptions?: ScriptOptions;
  readonly optionalEndpoints: boolean;
}

export const INTEGRATIONS: readonly IntegrationMeta[] = [
  {
    kind: "host-chat",
    slug: "byo-chat",
    title: "Свой чат",
    summary: `Чат хоста без store: хост сам ведёт сообщения и ходит на сервер, показан только их рендер — validate(data) → A2UISurface, действия кнопок уходят в chat.sendAction. Без store ответ не может обновить более раннюю поверхность, поэтому каждый ответ — новая карточка. ${PROVIDER} Попробуйте: «покажи карточку», нажмите «Подтвердить», «долго», «сбой».`,
    live: LIVE,
    file: "packages/atomic-a2ui-playground/src/integrations/byo-chat.tsx",
    scriptOptions: { updateInPlace: false },
    optionalEndpoints: true,
  },
  {
    kind: "host-chat",
    slug: "byo-chat-store",
    title: "Свой чат + store",
    summary: `То же внутри A2UIStore (useA2UIStore().validate): ответ с обновлением обновляет более раннюю поверхность на месте, а повторный показ не применяется заново. ${PROVIDER} Попробуйте: «покажи карточку», нажмите «Подтвердить».`,
    live: LIVE,
    file: "packages/atomic-a2ui-playground/src/integrations/byo-chat-store.tsx",
    optionalEndpoints: true,
  },
];
