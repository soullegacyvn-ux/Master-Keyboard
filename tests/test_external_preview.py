"""Run python3 -B tests/test_external_preview.py with aiohttp available."""
import importlib.util
import os
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import ModuleType
from unittest.mock import patch


spec = importlib.util.spec_from_file_location("keyboard", Path(__file__).resolve().parents[1] / "main.py")
keyboard = importlib.util.module_from_spec(spec)
with patch.dict(sys.modules, {"decky": ModuleType("decky")}):
    spec.loader.exec_module(keyboard)


class ExternalPreviewTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.runtime = Path(tmp.name)
        self.browser = self.runtime / "browser.sock"
        self.codex = self.runtime / "master-keyboard-codex.sock"
        self.keyboard = keyboard.Plugin()
        self.keyboard.settings = {"typing_preview": True, "enabled": True}
        self.enterContext(patch.object(keyboard, "gamescope_user_id", return_value=os.geteuid()))
        self.enterContext(patch.dict(os.environ, XDG_RUNTIME_DIR=tmp.name))
        self.registration = self.enterContext(patch.object(keyboard, "registered_browser_preview",
                                                           return_value=self.browser))

    async def test_prefer_previous_provider_without_caching_text_or_trusting_a_stale_path(self):
        calls = []
        text = "one"
        focused = self.browser

        async def read(provider, uid):
            calls.append(provider)
            self.assertEqual(uid, os.geteuid())
            if provider == focused:
                return {"text": text, "anchor": 1, "caret": 1}

        self.keyboard._read_external_preview = read
        preview = self.keyboard.get_gamescope_external_preview
        self.assertEqual((await preview())["text"], "one")
        self.assertEqual(calls, [self.codex, self.browser])
        calls.clear()
        text = "two"
        self.registration.return_value = focused = self.runtime / "new.sock"
        self.assertEqual((await preview())["text"], "two")
        self.assertEqual(calls, [focused])
        calls.clear()
        focused = self.codex
        self.assertEqual((await preview())["text"], "two")
        self.assertEqual(calls, [self.registration.return_value, self.codex])
        calls.clear()
        focused = None
        self.assertIsNone(await preview())
        self.assertEqual(calls, [self.codex, self.registration.return_value])

    async def test_disabling_preview_cancels_fallback(self):
        async def disabled(provider, _uid):
            self.assertEqual(provider, self.codex)
            self.keyboard.settings["typing_preview"] = False

        self.keyboard._read_external_preview = disabled
        self.assertIsNone(await self.keyboard.get_gamescope_external_preview())
        self.registration.assert_not_called()

    async def test_response_from_superseded_window_is_dropped(self):
        async def moved(provider, _uid):
            if provider == self.browser:
                self.registration.return_value = self.runtime / "different.sock"
                return {"text": "old", "anchor": 1, "caret": 1}

        self.keyboard._read_external_preview = moved
        self.assertIsNone(await self.keyboard.get_gamescope_external_preview())


if __name__ == "__main__":
    unittest.main()
