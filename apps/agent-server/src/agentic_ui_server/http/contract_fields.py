"""The fields of the HTTP API contract (``contract.py`` builds its routes from them): one definition per field,
shared by every route that carries it, so the dispatcher's checks and ``SERVER-CONTRACT.md`` say the same."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Field:
    name: str
    type: str
    """``string`` | ``object`` | ``boolean`` | ``integer`` | ``array`` | ``any`` (JSON types)."""
    required: bool
    meaning: str
    max_length: int | None = None
    """A string of 1..max_length printable characters (A4b-H3: ``api.py`` checks it, ``contract_doc`` states it)."""

    @property
    def constraint(self) -> str:
        return f"1..{self.max_length} printable characters" if self.max_length else ""


CHAT_ID = Field("chatId", "string", True, "conversation id chosen by the client; one agent session per chat", 200)
PROMPT_TEXT = Field("text", "string", True, "the user's paste and instruction, as typed")
REQUEST_ID = Field(
    "requestId",
    "string",
    False,
    "A4-08: id of one logical request, kept by the client's retry of it: a request with the chat's running "
    "request's `requestId` joins it (one agent turn, the same answer); without it a `/prompt` joins only a running "
    "one with the same `text`",
    200,
)
REPAIR_OF = Field(
    "repairOf",
    "string",
    False,
    "DEC-064: the `turnId` of the chat's latest `ok` reply that the client rejected (an expression or render error, "
    "its own validator): the server first rolls the chat's surface state back to before that turn, then runs this "
    "prompt (the client's exact errors) as its repair, checked against what the client shows; any other id changes "
    "nothing. A server without the rollback ignores it",
    200,
)
CONTINUED = Field(
    "continued",
    "boolean",
    False,
    "`true` when the client continues a chat that has earlier turns (it keeps them): a chat this server does not "
    "hold (restarted, or forgotten by the idle reaper) → 409 `unknown_chat`, and the client resends the request "
    "with `history`",
)
HISTORY = Field(
    "history",
    "object",
    False,
    "the chat as the client kept it, for a chat this server does not hold (sent after 409 `unknown_chat`): "
    "`{replies: [[A2UI messages of every reply the client applied, oldest first]], turns: [{request: {kind: "
    '"prompt", text} | {kind: "action", surfaceId, event}, text}]}` (the newest turns, oldest first). The '
    "chat is rebuilt from it: the catalog locked, the surface state (SV-C28) remade by merging every reply in "
    "order (the updates of a surface the rebuilt state does not hold are left out of their reply: the client may "
    "trim its oldest replies), the earlier turns and the shown surfaces given to the model with this request. At "
    "most 500 replies and 40 turns of 20000 characters, and 5 seconds of rebuilding work; a reply invalid for the "
    "catalog, a malformed entry or a history that takes longer to rebuild → 400 `bad_history`. "
    "Ignored for a chat the server holds",
)
CATALOG_ID = Field(
    "catalogId",
    "string",
    False,
    "the catalog this chat uses (components, system prompt, `contractVersion`); omit it for the default (the "
    "catalog the server bundles); an id the server does not bundle → 400 `unknown_catalog`",
    200,
)
CLIENT_CATALOG = Field(
    "catalogId",
    "string",
    False,
    "the client's catalog: names the answer's `contractVersion` while the chat has no catalog yet (before its first "
    "`/prompt`); an unknown id is ignored",
    200,
)
CONTRACT_VERSION = Field(
    "contractVersion",
    "string",
    True,
    "DEC-056: `<catalogId> sha256:<12 hex>` of the catalog this server validates against (= handover/manifest.json "
    "`contractVersion`); in every JSON answer, errors included. A client built for another contract (or an answer "
    "without it) must not render: show a version mismatch instead",
)
OUTCOME = (
    Field("chatId", "string", True, "echo of the request's chatId"),
    Field("status", "string", True, "`ok` (text + valid UI, or text only), `fallback` (UI failed) or `cancelled`"),
    Field(
        "messages",
        "array",
        True,
        "A2UI v0.9 messages, always valid for the catalog; `[]` for a text-only `ok`, a `cancelled`, and a `fallback` "
        'with `reply.fallback = "text"` (SV-C27)',
    ),
    Field("text", "string", True, "the agent's prose outside the UI block, always shown (kept in a fallback)"),
    Field("fallback", "boolean", True, "`true` exactly when status is `fallback`"),
    Field("errors", "array", True, "problems of the last invalid reply (strings); `[]` when ok"),
    Field("attempts", "integer", True, "agent replies used: 1 first reply + repairs"),
    Field(
        "reason", "string", False, "fallback cause: invalid, timeout, crash, agent_error, start_failed, server_error"
    ),
    Field("durationMs", "integer", True, "wall time of the request"),
    Field("model", "string", False, "the model the turn ran (the agent accepted it); null = the CLI default"),
    Field(
        "turnId",
        "string",
        False,
        "DEC-064: `ok` only (else null): the id of this reply in the chat's surface state; a `/prompt` repairing it "
        "sends it as `repairOf`",
    ),
)
ERROR = (
    Field(
        "error",
        "string",
        True,
        "machine code: bad_json, bad_request, unknown_model, unknown_catalog, unknown_chat, bad_history, queue_full, …",
    ),
    Field("message", "string", True, "human-readable detail (never contains secrets)"),
    CONTRACT_VERSION,
)
