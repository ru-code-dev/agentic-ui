"""The only module that spawns processes (PLAN §0): the agent child in its own process group.

``start_new_session=True`` makes the child a group leader, so ``terminate``/``kill`` signal the whole group and
also reap grandchildren (MCP servers, a relaunched CLI). stderr is always drained (an unread pipe queues in the
child's memory or blocks it, RESEARCH §C, R4): it is logged live at DEBUG with the chat label and pid (SV-C16),
ANSI colours stripped and the lines of one write collapsed into one record (Node's ``console.error`` of an object is
a dozen painted lines; a failed turn is summarised by the session's ✗ lines at INFO), and the last lines are kept
in a ring buffer for error reports. The spawn log shows argv (secret flag values masked and registered for
redaction) and env KEYS, never values; the exit code is logged when the child ends.
"""

import asyncio
import collections
import os
import signal

from ..log import event, get_logger, mask_args, redact, register_arg_secrets, register_env_secrets, strip_ansi
from ..settings import LimitSettings
from .spawn import SpawnSpec

_log = get_logger("agent.process")
_stderr_log = get_logger("agent.stderr")
_STDERR_CHUNK = 64 * 1024
_STDERR_GAP = 0.02
_LINE_BREAK = " ⏎ "


class AgentProcess:
    def __init__(self, proc: asyncio.subprocess.Process, limits: LimitSettings, label: str) -> None:
        self._proc, self._label, self._max_line = proc, label, limits.max_line_bytes
        self._stderr: collections.deque[str] = collections.deque(maxlen=limits.stderr_lines)
        self._killed = False
        loop = asyncio.get_running_loop()
        self._stderr_task = loop.create_task(self._drain_stderr())
        self._exit_task = loop.create_task(self._watch_exit())

    @classmethod
    async def start(cls, spec: SpawnSpec, limits: LimitSettings, label: str = "agent") -> "AgentProcess":
        """Spawn the child (raises ``OSError`` when the binary cannot be executed)."""
        register_env_secrets(spec.env)
        register_arg_secrets(spec.argv)
        _log.debug("[%s] spawning argv=%s cwd=%s env_keys=%s", label, mask_args(spec.argv), spec.cwd, sorted(spec.env))
        proc = await asyncio.create_subprocess_exec(
            *spec.argv,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            cwd=spec.cwd,
            env=dict(spec.env),
            limit=limits.max_line_bytes,
            start_new_session=True,
        )
        event(_log, "agent", label, "agent started", pid=proc.pid)
        return cls(proc, limits, label)

    @property
    def pid(self) -> int:
        return self._proc.pid

    @property
    def stdout(self) -> asyncio.StreamReader:
        return self._proc.stdout

    @property
    def stdin(self) -> asyncio.StreamWriter:
        return self._proc.stdin

    @property
    def returncode(self) -> int | None:
        return self._proc.returncode

    def stderr_tail(self, lines: int = 20) -> str:
        return redact("\n".join(list(self._stderr)[-lines:]))

    async def wait_exit(self, timeout: float | None = None) -> int | None:
        """Wait for the child to exit; returns its code, or None on timeout."""
        try:
            code = await asyncio.wait_for(asyncio.shield(self._exit_task), timeout)
        except TimeoutError:
            _log.debug("[%s pid=%s] still running after %ss", self._label, self.pid, timeout)
            return None
        try:  # let the stderr drain catch the last lines (bounded, like ru-code CHILD_EXIT_READ_TIMEOUT_MS)
            await asyncio.wait_for(asyncio.shield(self._stderr_task), 0.5)
        except TimeoutError:
            _log.debug("[%s pid=%s] stderr still open after exit (grandchild holds it)", self._label, self.pid)
        return code

    def _signal_group(self, sig: int) -> None:
        try:
            os.killpg(self._proc.pid, sig)
        except ProcessLookupError:
            _log.debug("[%s pid=%s] %s: process group already gone", self._label, self.pid, signal.Signals(sig).name)
        except PermissionError as exc:
            _log.warning("[%s pid=%s] cannot send %s: %s", self._label, self.pid, signal.Signals(sig).name, exc)

    def kill(self) -> None:
        """SIGKILL the process group (immediate)."""
        if self._proc.returncode is None:
            _log.info("[%s pid=%s] SIGKILL process group", self._label, self.pid)
        self._killed = True
        self._signal_group(signal.SIGKILL)

    async def terminate(self, grace: float) -> int | None:
        """SIGTERM the group, then SIGKILL after ``grace`` seconds."""
        if self._proc.returncode is None:
            self._killed = True
            _log.debug("[%s pid=%s] SIGTERM process group", self._label, self.pid)
            self._signal_group(signal.SIGTERM)
            if await self.wait_exit(grace) is None:
                _log.warning("[%s pid=%s] ignored SIGTERM for %.1fs", self._label, self.pid, grace)
                self.kill()
        code = await self.wait_exit(grace)
        if self._proc.stdin is not None and not self._proc.stdin.is_closing():
            self._proc.stdin.close()
        return code

    async def _watch_exit(self) -> int:
        code = await self._proc.wait()
        kind = "agent" if code == 0 or self._killed else "warning"
        event(_log, kind, self._label, "agent exited", pid=self.pid, code=code, stopped_by_us=self._killed)
        return code

    @property
    def label(self) -> str:
        return self._label

    async def _drain_stderr(self) -> None:
        """Read stderr as it comes: one burst (the chunks of one write, or of writes closer than ``_STDERR_GAP``
        to each other: Python line-buffers stderr, Node may write an object line by line) is one DEBUG record of
        its complete lines; a line without end (a spinner) waits for its end, or is cut at ``max_line_bytes``."""
        reader, pending = self._proc.stderr, b""
        while reader is not None:
            try:
                chunk = await reader.read(_STDERR_CHUNK)
                while chunk and len(chunk) < _STDERR_CHUNK:  # a burst: wait a moment for its next chunk
                    try:
                        async with asyncio.timeout(_STDERR_GAP):
                            more = await reader.read(_STDERR_CHUNK - len(chunk))
                    except TimeoutError:
                        break
                    if not more:
                        break
                    chunk += more
            except (ConnectionError, OSError) as exc:
                _stderr_log.warning("[%s pid=%s] stderr read failed: %s", self._label, self.pid, exc)
                return
            if not chunk:
                if pending:
                    self._log_stderr([pending])
                return
            *lines, pending = (pending + chunk).split(b"\n")
            if len(pending) > self._max_line:
                lines.append(pending)
                pending = b""
            if lines:
                self._log_stderr(lines)

    def _log_stderr(self, raw: list[bytes]) -> None:
        lines = [strip_ansi(line.decode("utf-8", errors="replace").rstrip("\r")) for line in raw]
        self._stderr.extend(lines)
        if shown := [" ".join(line.split()) for line in lines if line.strip()]:
            _stderr_log.debug("[%s pid=%s] stderr: %s", self._label, self.pid, _LINE_BREAK.join(shown))
