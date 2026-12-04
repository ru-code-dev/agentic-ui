import type { KitLayout } from "@agentic-ui/kit-settings";
import { Bubble } from "./bubble.tsx";
import { ChatContainer } from "./chat-container.tsx";
import { PreviewPage } from "./preview-page.tsx";

export const layout: KitLayout = { PreviewPage, ChatContainer, Bubble };
