"""The tests' HTTP client: its timeout covers a slow real turn (F-1; the 60 s default cut a 50-70 s tier-4 turn)."""

import unittest
from unittest import mock

from ..support import http_client
from ..support.http_client import call, stub_app, stub_settings, turn_budget
from ..support.stub_session import again, reply


class TurnBudgetTest(unittest.TestCase):
    def test_budget_covers_the_first_reply_and_every_repair(self) -> None:
        """turn_budget = turn_s x (1 + repair.max_attempts) + margin: the tier-4 suites' 180 s turn with 1 repair."""
        settings = stub_settings(timeouts__turn_s="180", repair__max_attempts="1")
        self.assertEqual(turn_budget(settings), 180 * 2 + http_client.TURN_MARGIN_S)
        self.assertEqual(turn_budget(stub_settings(timeouts__turn_s="10", repair__max_attempts="0")), 10 + 30)


class SlowTurnTest(unittest.TestCase):
    def test_a_turn_longer_than_the_default_timeout_is_cut_off_without_a_budget_and_not_with_one(self) -> None:
        """a fake turn of 0.8 s against a patched 0.3 s default: the default client times out, the budget one gets
        the reply (the real 60 s default against a 50-70 s model turn, scaled down)."""
        body = {"chatId": "slow", "text": "x"}
        steps = {"slow": [("slow", 0.8, reply(again()))], "slow2": [("slow", 0.8, reply(again()))]}
        app, _ = stub_app(self, steps, timeouts__turn_s="5")
        with mock.patch.object(http_client, "DEFAULT_TIMEOUT_S", 0.3):
            with self.assertRaises(TimeoutError):
                call(app.url, "/prompt", body)
            status, answer, _ = call(app.url, "/prompt", {**body, "chatId": "slow2"}, timeout=turn_budget(app.settings))
        self.assertEqual((status, answer["status"]), (200, "ok"), answer)


if __name__ == "__main__":
    unittest.main()
