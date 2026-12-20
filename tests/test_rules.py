import importlib.util
import json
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


class ScheduleCleanupTests(unittest.TestCase):
    def test_safety_confirmation_only_cancels_checkin_schedules(self):
        with mock.patch.object(api, "delete_schedule") as delete_schedule:
            api.delete_checkin_schedules("trip-123")
        self.assertEqual(
            [call.args[0] for call in delete_schedule.call_args_list],
            ["trip-123-checkin-reminder", "trip-123-checkin-escalation"],
        )

    def test_safe_checkin_keeps_trip_eta_schedules(self):
        fake_table = mock.Mock()
        fake_table.get_item.return_value = {"Item": {"tripId": "trip-123", "status": "active"}}
        with (
            mock.patch.object(api, "table", return_value=fake_table),
            mock.patch.object(api, "delete_checkin_schedules") as delete_checkin,
            mock.patch.object(api, "delete_trip_schedules") as delete_all,
        ):
            result = api.check_in("trip-123", {"response": "safe"})
        self.assertEqual(result["statusCode"], 200)
        delete_checkin.assert_called_once_with("trip-123")
        delete_all.assert_not_called()


class SafetyEventTests(unittest.TestCase):
    def test_safety_status_event_is_saved_with_server_timestamp(self):
        fake_table = mock.Mock()
        fake_table.get_item.return_value = {"Item": {"tripId": "trip-123", "status": "active"}}
        payload = {
            "status": "CAUTION",
            "score": 40,
            "confidence": 80,
            "recommendation": "Allow extra travel time.",
            "missing": ["Route deviation"],
            "factors": [{"key": "Weather", "label": "Reduced visibility", "contribution": 25}],
        }
        with mock.patch.object(api, "table", return_value=fake_table):
            result = api.safety_event("trip-123", payload)
        self.assertEqual(result["statusCode"], 201)
        stored = fake_table.update_item.call_args.kwargs["ExpressionAttributeValues"][":events"]
        self.assertEqual(stored[0]["status"], "CAUTION")
        self.assertEqual(stored[0]["reasons"], ["Reduced visibility"])
        self.assertTrue(stored[0]["at"].endswith("Z"))

    def test_invalid_safety_score_is_rejected(self):
        with self.assertRaises(api.Err) as error:
            api.safety_event("trip-123", {
                "status": "CAUTION",
                "score": 101,
                "confidence": 50,
                "recommendation": "Continue monitoring.",
                "factors": [],
            })
        self.assertEqual(error.exception.code, 400)


class LazyClientTests(unittest.TestCase):
    def test_api_and_alert_modules_import_without_aws_clients(self):
        self.assertIsNone(api._ddb)
        self.assertIsNone(api._sch)
        self.assertIsNone(api._ses)
        self.assertIsNone(alert._table)
        self.assertIsNone(alert._ses)


if __name__ == "__main__":
    unittest.main()
