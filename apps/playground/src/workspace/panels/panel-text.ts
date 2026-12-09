import { plural } from "../../lib/plural.ts";

/** The words of the Events panel; the Workspace shows the English ones, the Russian chat views the Russian ones. */
export interface EventsText {
  readonly emptyTitle: string;
  readonly emptyHint: string;
  readonly count: (events: number) => string;
  readonly clear: string;
}

/** The words of the Data model panel. */
export interface DataModelText {
  readonly emptyTitle: string;
  readonly emptyHint: string;
  readonly editorLabel: (surfaceId: string) => string;
  readonly apply: string;
  readonly revert: string;
  readonly live: string;
  readonly edited: string;
}

export const EVENTS_EN: EventsText = {
  emptyTitle: "No events yet",
  emptyHint: "Press a button in the preview: its action, context and data model appear here.",
  count: (events) => `${events} ${events === 1 ? "event" : "events"}`,
  clear: "Clear",
};

export const EVENTS_RU: EventsText = {
  emptyTitle: "Событий пока нет",
  emptyHint: "Нажмите кнопку в превью: здесь появятся её действие, контекст и модель данных.",
  count: (events) => plural(events, ["событие", "события", "событий"]),
  clear: "Очистить",
};

export const DATA_MODEL_EN: DataModelText = {
  emptyTitle: "No data model yet",
  emptyHint: "Surfaces report their data model here as soon as the preview renders them.",
  editorLabel: (surfaceId) => `Data model of ${surfaceId}`,
  apply: "Apply",
  revert: "Revert",
  live: "Live — updates as you interact with the preview",
  edited: "Edited — Apply sends updateDataModel to the preview",
};

export const DATA_MODEL_RU: DataModelText = {
  emptyTitle: "Модели данных пока нет",
  emptyHint: "Поверхности покажут здесь свою модель данных, как только превью их отрисует.",
  editorLabel: (surfaceId) => `Модель данных ${surfaceId}`,
  apply: "Применить",
  revert: "Вернуть",
  live: "Живая модель: обновляется при работе с превью",
  edited: "Изменено: «Применить» отправит updateDataModel в превью",
};
