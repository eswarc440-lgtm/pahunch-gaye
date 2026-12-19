import importlib.util
import pathlib
import secrets
import unittest
from unittest import mock


ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("trip_api", ROOT / "src" / "api" / "app.py")
api = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(api)
ALERT_SPEC = importlib.util.spec_from_file_location("trip_alert", ROOT / "src" / "alert" / "app.py")
alert = importlib.util.module_from_spec(ALERT_SPEC)
ALERT_SPEC.loader.exec_module(alert)


class FogRulesTests(unittest.TestCase):
    def test_visibility_bands(self):
        self.assertEqual(api.fog_extra_pct(199), 50)
        self.assertEqual(api.fog_extra_pct(200), 25)
        self.assertEqual(api.fog_extra_pct(999), 25)
        self.assertEqual(api.fog_extra_pct(1000), 0)

    def test_forecast_failure_adds_25_percent(self):
        with mock.patch.object(api, "urlopen", side_effect=TimeoutError):
            result = api.weather((16.5, 80.6), 1000, 5000)
        self.assertFalse(result["ok"])
        self.assertEqual(result["pct"], 25)


class ExtensionTests(unittest.TestCase):
    def test_extension_arithmetic_for_normal_and_demo(self):
        self.assertEqual(api.extension_delta(15, demo=False), 900)
        self.assertEqual(api.extension_delta(15, demo=True), 15)

    def test_extension_limit_and_range(self):
        self.assertEqual(api.extension_total(225, 15), 240)
        with self.assertRaises(ValueError):
            api.extension_total(225, 30)
        with self.assertRaises(ValueError):
            api.extension_delta(4, demo=False)
        with self.assertRaises(ValueError):
            api.extension_delta(121, demo=True)


class ContactTokenTests(unittest.TestCase):
    def test_generated_token_is_valid_and_bad_tokens_are_rejected(self):
        self.assertTrue(api.valid_contact_token(secrets.token_urlsafe(24)))
        for token in ("", "a" * 31, "a" * 33, "bad/token" + "a" * 23):
            self.assertFalse(api.valid_contact_token(token))


class LazyClientTests(unittest.TestCase):
    def test_api_and_alert_modules_import_without_aws_clients(self):
        self.assertIsNone(api._ddb)
        self.assertIsNone(api._sch)
        self.assertIsNone(api._ses)
        self.assertIsNone(alert._table)
        self.assertIsNone(alert._ses)


if __name__ == "__main__":
    unittest.main()
