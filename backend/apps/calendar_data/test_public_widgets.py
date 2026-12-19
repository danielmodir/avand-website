import os
import time
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from django.test import SimpleTestCase
from rest_framework.test import APIClient

from . import public_widgets as providers


class PublicWidgetTests(SimpleTestCase):
    def setUp(self):
        providers._cache.clear()
        self.stamp = datetime.now(timezone.utc).isoformat()

    def test_market_units_timestamps_and_expired_fallback(self):
        fixture = {"items": [{"id": key, "unit": "IRT", "price": 100 + i, "updated_utc": self.stamp, "stale": False}
                             for i, key in enumerate(providers.MARKET_IDS)]}
        fixture["items"][2]["updated_utc"] = (datetime.now(timezone.utc)-timedelta(days=1)).isoformat()
        with patch.object(providers, "_read", return_value=fixture) as read:
            data = providers.market()
            self.assertEqual(len(data["items"]), 4)
            self.assertEqual(data["items"][0]["price_toman"], 100)
            self.assertTrue(data["items"][2]["stale"])
            self.assertEqual(providers.market(), data)
            self.assertEqual(read.call_count, 1)
        providers._cache["market"] = (time.time()-601, data)
        with patch.object(providers, "_read", side_effect=OSError("network")):
            old = providers.market()
            self.assertTrue(old["stale"])
            self.assertEqual(old["items"][0]["updated_at"], data["items"][0]["updated_at"])
            providers._cache["market"] = (time.time()-86401, data)
            with self.assertRaisesRegex(ValueError, "provider_unavailable"):
                providers.market()

    def test_wrong_units_and_bad_prices_never_become_local_currency(self):
        for unit, price in (("USD", 10), ("IRT", float("nan")), ("IRT", -5), ("IRT", True)):
            with patch.object(providers, "_read", return_value={"items": [{"id":"usd", "unit":unit, "price":price, "updated_utc":self.stamp}]}):
                with self.assertRaises(ValueError):
                    providers.market()

    def test_city_rounding_and_commercial_configuration_boundary(self):
        fixture = {"current": {"temperature_2m": 18.5, "weather_code": 2, "time": self.stamp}}
        with patch.dict(os.environ, {"OPEN_METEO_API_KEY":""}), patch.object(providers, "_read", return_value=fixture) as read:
            result = providers.weather("35.712345", "51.412345", preview=True)
            self.assertEqual(result["temperature"], 18.5)
            self.assertIn("latitude=35.7", read.call_args.args[0])
            self.assertNotIn("35.712345", read.call_args.args[0])
        met = {"properties": {"timeseries": [{"time": self.stamp, "data": {
            "instant": {"details": {"air_temperature": 11.5}},
            "next_1_hours": {"summary": {"symbol_code": "rain"}},
        }}]}}
        with patch.dict(os.environ, {"OPEN_METEO_API_KEY":""}), patch.object(providers, "_read", return_value=met) as read:
            result = providers.weather("35.712345", "51.412345")
            self.assertEqual(result["temperature"], 11.5)
            self.assertEqual(result["code"], 61)
            self.assertEqual(result["source"], "MET Norway")
            self.assertIn("api.met.no", read.call_args.args[0])
            self.assertIn("lat=35.7&lon=51.4", read.call_args.args[0])
            self.assertNotIn("35.712345", read.call_args.args[0])

    def test_public_routes_errors_never_leak_provider_details(self):
        client = APIClient()
        with patch.object(providers, "_read", side_effect=OSError("private provider credential")) as read:
            self.assertEqual(client.get("/api/v1/public/weather?lat=999&lon=0").status_code, 400)
            self.assertEqual(read.call_count, 0)
            response = client.get("/api/v1/public/market")
            self.assertEqual(response.status_code, 503)
            self.assertNotIn("credential", response.content.decode())
            self.assertEqual(response["Cache-Control"], "no-store")

    def test_reference_cache_is_bounded(self):
        for i in range(129):
            providers._cached(str(i), 600, lambda: {"public":True})
        self.assertEqual(len(providers._cache), 128)
