"""Run python3 -B -m unittest discover -s tests with aiohttp available."""
import asyncio
import importlib.util
import sys
import unittest
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch


spec = importlib.util.spec_from_file_location("keyboard", Path(__file__).resolve().parents[1] / "main.py")
keyboard = importlib.util.module_from_spec(spec)
with patch.dict(sys.modules, {"decky": ModuleType("decky")}):
    spec.loader.exec_module(keyboard)


class SettingsTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        plugin = self.plugin = keyboard.Plugin()
        plugin.public = SimpleNamespace(unlocked={"Industrial"}, effective_pack={}, expire_trial=lambda: False)
        plugin.settings = {**keyboard.DEFAULTS, "enabled": True, "shape": "Industrial"}
        plugin.settings_path = Path("unused-settings.json")
        plugin.render_lock = object()
        plugin.theme = keyboard.Theme(keyboard.THEME_ASSETS, plugin.public.unlocked)
        plugin.desired = plugin.theme.stylesheet(plugin.live_settings())
        plugin.theme.stylesheet = Mock(wraps=plugin.theme.stylesheet)
        plugin.change = asyncio.Event()
        self.write = self.enterContext(patch.object(keyboard, "write_settings"))

    def test_live_theme_supports_both_steam_keyboards_and_preserves_cap_optimization(self):
        css, _ = self.plugin.desired
        self.assertEqual(set(self.plugin.theme.aliases), set(keyboard.STEAM_CLASSES))
        self.assertIn(".DefaultTheme:is(._45rH7-kY4P2uVEb3TxZhm,.cpMYQEmzrwE-)", css)
        self.assertIn(":is(._2KhPXikozxMpbIRo_6jPxW,.XAg5S4OXHfs-)", css)
        self.assertIn("[data-mk-cap-pressed][data-key-row]", css)

    def test_offline_preview_keeps_its_original_selectors(self):
        html = self.plugin.theme.preview(self.plugin.live_settings())
        self.assertIn(".DefaultTheme._45rH7-kY4P2uVEb3TxZhm", html)
        self.assertIn("._2KhPXikozxMpbIRo_6jPxW", html)
        self.assertNotIn("cpMYQEmzrwE-", html)
        self.assertNotIn("XAg5S4OXHfs-", html)

    async def test_hook_preferences_reuse_live_css_and_still_notify_steam(self):
        plugin = self.plugin
        desired = plugin.desired
        for patch in ({"typing_preview": True}, {"split_keyboard": True}, {"typing_sound_style": "Off"},
                      {"key_press_effect": "RGB Underglow"}, {"double_space_period": False}):
            plugin.change.clear()
            await plugin.set_settings(patch)
            self.assertTrue(plugin.change.is_set())
            self.assertIs(plugin.desired, desired)
            self.write.assert_called_with(plugin.settings_path, plugin.settings)
        plugin.theme.stylesheet.assert_not_called()
        self.assertEqual(desired, plugin.theme.stylesheet(plugin.live_settings()))

    async def test_panel_changes_do_not_wake_steam_and_mixed_changes_rebuild_css(self):
        plugin = self.plugin
        await plugin.set_settings({"preview_open": True})
        self.assertFalse(plugin.change.is_set())
        self.write.assert_called_once()
        plugin.theme.stylesheet.assert_not_called()
        original = plugin.desired
        await plugin.set_settings({"typing_preview": True, "focus_brightness": 130})
        plugin.theme.stylesheet.assert_called_once()
        self.assertNotEqual(plugin.desired, original)
        self.assertTrue(plugin.change.is_set())

    async def test_editor_shortcuts_share_the_current_dispatcher(self):
        self.plugin._codex_editor_action = AsyncMock(return_value=True)
        for command in ("copy", "select-all"):
            self.assertTrue(await self.plugin.editor_shortcut_gamescope_codex(command))
            self.plugin._codex_editor_action.assert_awaited_with(command)


    def test_inactive_themes_stay_unloaded_and_shared_sheets_survive_switches(self):
        reads = []
        original = Path.read_text

        def observe(path, *args, **kwargs):
            reads.append(path.name)
            return original(path, *args, **kwargs)

        with patch.object(Path, "read_text", observe):
            theme = keyboard.Theme(keyboard.THEME_ASSETS, {"Industrial", "PastelPlush"})
            settings = {**keyboard.DEFAULTS, "shape": "Industrial"}
            self.assertEqual(theme.stylesheet(settings), ("", ""))
            self.assertEqual(reads, ["class-aliases.json"])
            settings["enabled"] = True
            first = theme.stylesheet(settings)
            self.assertNotIn("plush-keycap-art.css", reads)
            self.assertNotIn("preview.html", reads)
            reads.clear()
            self.assertEqual(theme.stylesheet(settings), first)
            self.assertEqual(reads, [])
            preview = theme.preview({**settings, "shape": "PastelPlush"})
            self.assertIn("plush-keycap-art.css", reads)
            self.assertNotIn("keys.css", reads)
            self.assertNotIn("industrial-gray.css", theme.sheets)
            self.assertNotEqual(theme.preview(settings), preview)
            self.assertEqual(reads.count("preview.html"), 1)
            self.assertNotIn("plush-keycap-art.css", theme.sheets)
            self.assertEqual(theme.stylesheet(settings), first)

    def test_failed_theme_switch_leaves_current_styles_ready(self):
        theme = keyboard.Theme(keyboard.THEME_ASSETS, {"Industrial", "Translucent"})
        industrial = self.plugin.settings
        current = theme.stylesheet(industrial)
        with patch.object(Path, "read_text", side_effect=OSError("unavailable")):
            with self.assertRaises(OSError):
                theme.stylesheet({**industrial, "shape": "Translucent"})
            self.assertEqual(theme.stylesheet(industrial), current)

    async def test_disabled_renderer_sleeps_until_trial_expiry_or_settings_change(self):
        plugin = self.plugin
        plugin.reconcile = AsyncMock()
        plugin.public.trial_pack = {}
        waits = []

        async def stop_at_wait(coro, delay):
            coro.close()
            waits.append(delay)
            raise asyncio.CancelledError

        with patch.object(keyboard.asyncio, "wait_for", stop_at_wait):
            for lock, seconds in [(None, 3600), (object(), 3600), (object(), 0.5)]:
                plugin.render_lock = lock
                plugin.public.trial_remaining = seconds
                with self.assertRaises(asyncio.CancelledError):
                    await plugin.watch()
        self.assertEqual(waits, [3600, keyboard.POLL_INTERVAL, 0.5])
        self.assertEqual(plugin.reconcile.await_count, 2)

if __name__ == "__main__":
    unittest.main()
