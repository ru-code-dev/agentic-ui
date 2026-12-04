import type { KitIntegration } from "@agentic-ui/kit-settings";
import { ByoChat } from "./integrations/byo-chat.tsx";
import byoChat from "./integrations/byo-chat.tsx?raw";
import { ByoChatStore } from "./integrations/byo-chat-store.tsx";
import byoChatStore from "./integrations/byo-chat-store.tsx?raw";

const LIVE = "Live: наш агент-сервер по api/ рядом со страницей (pnpm dev: прокси /api).";
const PROVIDER =
  "ChakraProvider (v1) хоста оборачивает всё приложение, а не сообщения: здесь он в контейнере чата, packages/atomic-a2ui-playground/src/layout/chat-container.tsx.";

export const integrations: readonly KitIntegration[] = [
  {
    kind: "host-chat",
    slug: "byo-chat",
    title: "Свой чат",
    summary: `Чат хоста без store: хост сам ведёт сообщения и ходит на сервер, показан только их рендер — validate(data) → A2UISurface, действия кнопок уходят в chat.sendAction. Без store ответ не может обновить более раннюю поверхность, поэтому каждый ответ — новая карточка. ${PROVIDER} Попробуйте: «покажи карточку», нажмите «Подтвердить», «долго», «сбой».`,
    live: LIVE,
    Demo: ByoChat,
    file: "packages/atomic-a2ui-playground/src/integrations/byo-chat.tsx",
    source: byoChat,
    scriptOptions: { updateInPlace: false },
    optionalEndpoints: true,
  },
  {
    kind: "host-chat",
    slug: "byo-chat-store",
    title: "Свой чат + store",
    summary: `То же внутри A2UIStore (useA2UIStore().validate): ответ с обновлением обновляет более раннюю поверхность на месте, а повторный показ не применяется заново. ${PROVIDER} Попробуйте: «покажи карточку», нажмите «Подтвердить».`,
    live: LIVE,
    Demo: ByoChatStore,
    file: "packages/atomic-a2ui-playground/src/integrations/byo-chat-store.tsx",
    source: byoChatStore,
    optionalEndpoints: true,
  },
];
