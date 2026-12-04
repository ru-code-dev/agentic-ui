/** The Russian noun forms for 1, 2–4 and 5+ (11–14 take the last): `["ошибка", "ошибки", "ошибок"]`. */
export type PluralForms = readonly [one: string, few: string, many: string];

/** A count with its noun in the right Russian form: `plural(1, ERRORS)` is "1 ошибка", `plural(3, ERRORS)` "3 ошибки", `plural(5, ERRORS)` "5 ошибок". */
export function plural(count: number, [one, few, many]: PluralForms): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} ${one}`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} ${few}`;
  return `${count} ${many}`;
}
