/**
 * The reply transport the server's extractor expects, appended to atomic's package prompt to make the server's
 * system prompt. atomic's `prompt.md` has no transport section by design (it only describes the catalog); the
 * server speaks the `<a2ui-json>` transport and no-questions reply rules below (the server's a2ui/lexer.py +
 * conversation/prompts.py).
 */
export const ATOMIC_REPLY_RULES = `## Reply transport

The generated response MUST follow these rules:
- Reply with the complete UI as one A2UI JSON block: a single raw JSON array of A2UI v0.9 messages.
- Wrap that block in literal \`<a2ui-json>\` and \`</a2ui-json>\` tags (always include both; never wrap the tags in
  backticks and never replace the opening tag with a markdown code fence such as \`\`\`json).
- You may write short conversational text around the block; everything the user should see as UI goes inside it.
- Order components top-down: the \`root\` component first, and every parent before its children, so the UI can render
  as it streams.
- Never ask the user questions and never wait for an answer: make reasonable assumptions about anything missing or
  unclear and always reply with the complete UI.
`;
