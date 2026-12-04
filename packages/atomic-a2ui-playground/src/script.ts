import type { Script, ScriptOptions } from "@agentic-ui/kit-settings";
import { CATALOG_ID } from "atomic-a2ui/tooling";

const IN_PLACE_SURFACE = "request";

const message = (body: object) => ({ version: "v0.9", ...body });

const createSurface = (surfaceId: string) =>
  message({ createSurface: { surfaceId, catalogId: CATALOG_ID } });

const status = (surfaceId: string, value: string) =>
  message({ updateDataModel: { surfaceId, path: "/status", value } });

const card = (surfaceId: string, title: string) =>
  message({
    updateComponents: {
      surfaceId,
      components: [
        {
          id: "root",
          component: "Flex",
          direction: "column",
          gap: "3",
          p: "4",
          children: ["title", "status", "confirm"],
        },
        { id: "title", component: "Title", text: title, size: "md" },
        { id: "status", component: "Caption", text: { path: "/status" } },
        {
          id: "confirm",
          component: "Button",
          label: "Подтвердить",
          action: { event: { name: "confirm", context: {} } },
        },
      ],
    },
  });

const confirmation = (surfaceId: string) => [
  createSurface(surfaceId),
  message({
    updateComponents: {
      surfaceId,
      components: [
        {
          id: "root",
          component: "Flex",
          direction: "column",
          gap: "3",
          p: "4",
          children: ["title", "status"],
        },
        { id: "title", component: "Title", text: "Запрос подтверждён", size: "md" },
        { id: "status", component: "Caption", text: "Подтверждено" },
      ],
    },
  }),
];

export const atomicScript = ({ updateInPlace = true }: ScriptOptions = {}): Script => {
  let surfaces = 0;
  return (request) => {
    if (request.kind === "action")
      return {
        text: "Запрос подтверждён.",
        messages: updateInPlace
          ? [status(IN_PLACE_SURFACE, "Подтверждено")]
          : confirmation(`confirmed-${++surfaces}`),
      };
    const text = request.text.toLowerCase();
    if (/долго/.test(text)) return { text: "Готово, хотя и долго.", delayMs: 4000 };
    if (/сбой|ошибк/.test(text)) return { text: "сервис временно недоступен", failure: 503 };
    const shown = updateInPlace && surfaces > 0;
    const surfaceId = updateInPlace ? IN_PLACE_SURFACE : `request-${surfaces + 1}`;
    surfaces += 1;
    const created = shown
      ? []
      : [createSurface(surfaceId), status(surfaceId, "Ожидает подтверждения")];
    return { text: "Вот карточка запроса.", messages: [...created, card(surfaceId, request.text)] };
  };
};
