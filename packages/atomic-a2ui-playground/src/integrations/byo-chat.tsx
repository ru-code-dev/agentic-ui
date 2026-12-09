import type { KitHostChatProps } from "@agentic-ui/kit-settings";
import { A2UISurface, validate } from "atomic-a2ui";

export function ByoChat({ chat, RegularMessage }: KitHostChatProps) {
  return chat.messages.map((message) =>
    message.parts.map((part, index) => {
      const key = `${message.id}/${index}`;
      if (part.type !== "a2ui") return <RegularMessage key={key} role={message.role} part={part} />;
      const verdict = validate(part.data);
      return verdict.ok ? (
        <A2UISurface
          key={key}
          id={key}
          data={verdict.messages}
          onAction={chat.sendAction}
          fallback={({ errors }) => <p role="alert">Интерфейс не показан: {errors.join("; ")}</p>}
          onError={({ errors }) => chat.notify(`Интерфейс не показан: ${errors.join("; ")}`)}
        />
      ) : (
        <p key={key} role="alert">
          Интерфейс не прошёл проверку: {verdict.errors.join("; ")}
        </p>
      );
    }),
  );
}
