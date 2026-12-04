"""Tier 4 (opt-in): three real atomic ``/prompt`` turns through the HTTP server (server intent 9).

Each prompt asks for an atomic UI (Title/Text/Caption/Button/Flex/Grid) with ``catalogId``
``urn:atomic-a2ui:v1``; each must end valid against the atomic catalog (repairs allowed). The turn's
verdict, repairs used and duration are printed per turn. Same isolation as ``test_http_llm.py`` (temp
qwen home copy, key only in the child env, provider flags composed from ``WORKFLOW/llm.env``). Run alone:
``AGENTIC_UI_TEST_TIERS=4 "$WORKFLOW_PYTHON" -m unittest tests.integration.test_http_llm_atomic -v``.
"""

import json
import sys
import unittest

from agentic_ui_server.catalogs import atomic_catalog
from agentic_ui_server.serve import App
from agentic_ui_server.validation import validate_payload

from ..support.http_client import call, turn_budget
from ..support.tiers import make_settings, temp_dir
from .test_real_qwen_llm import PASSTHROUGH, QWEN_CLI, require_llm, tier4_environ

ATOMIC = atomic_catalog()
ATOMIC_ID = ATOMIC.catalog_id

PROMPTS = (
    "покажи карточку клиента Иван Петров с кнопками Открыть и Удалить",
    "сетка из трёх показателей: выручка, заказы, клиенты",
    "заголовок и две кнопки в ряд",
)


class HttpLlmAtomicTest(unittest.TestCase):
    def setUp(self) -> None:
        self.llm = require_llm()
        self.tmp = temp_dir(self)
        environ = tier4_environ(self.tmp, self.llm)
        sets = {
            "agent.bin": str(QWEN_CLI),
            "agent.env_passthrough": PASSTHROUGH,
            "timeouts.turn_s": "180",
            "timeouts.start_s": "60",
            "repair.max_attempts": "3",  # repairs allowed (SV-C17 budget)
            "server.port": "0",
        }
        self.settings = make_settings(self.tmp, sets, environ)
        self.model = self.llm["AGENTIC_UI_LLM_DEFAULT"]
        self.assertIn(self.model, self.settings.agent.extra_args, "flags from llm.env")

    def test_three_real_atomic_turns(self) -> None:
        """the real default model builds a valid atomic surface for each of three prompts (atomic catalogId)."""
        app = App(self.settings).start()
        self.addCleanup(app.close)
        results = []
        for index, prompt in enumerate(PROMPTS, start=1):
            chat_id = f"chat-tier4-atomic-{index}"
            status, body, _ = call(
                app.url,
                "/prompt",
                {"chatId": chat_id, "text": prompt, "catalogId": ATOMIC_ID},
                timeout=turn_budget(self.settings),
            )
            self.assertEqual(status, 200, body)
            record = {
                "prompt": prompt,
                "verdict": body["status"],
                "repairs": body["attempts"] - 1,
                "durationMs": body["durationMs"],
                "contractVersion": body["contractVersion"],
            }
            results.append(record)
            print(f"[tier4-atomic] {json.dumps(record, ensure_ascii=False)}", file=sys.stderr)
            self.assertEqual(body["status"], "ok", body.get("errors"))
            self.assertEqual(validate_payload(body["messages"], ATOMIC), [], f"prompt {index}: valid atomic surface")
            self.assertTrue(body["contractVersion"].startswith(f"{ATOMIC_ID} sha256:"))
        print(f"[tier4-atomic] summary {json.dumps(results, ensure_ascii=False)}", file=sys.stderr)


if __name__ == "__main__":
    unittest.main()
