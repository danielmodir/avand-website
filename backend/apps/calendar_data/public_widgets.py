"""Bounded public market/weather projections. Never accepts upstream URLs or user IDs."""
import json
import math
import os
import threading
import time
from datetime import datetime, timezone
from urllib.parse import urlencode
from urllib.request import Request, urlopen

_cache = {}
_lock = threading.Lock()
MARKET_IDS = ("usd", "eur", "silver-999", "gold-18k")


def _read(url):
    request = Request(url, headers={"User-Agent": "Toojibee/1.0 (https://github.com/danielmodir/avand-website)", "Accept": "application/json"})
    with urlopen(request, timeout=8) as response:
        raw = response.read(1_000_001)
    if len(raw) > 1_000_000:
        raise ValueError("provider_response_too_large")
    return json.loads(raw)


def _stamp(value):
    dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    if dt.timestamp() > time.time() + 300:
        raise ValueError("future_timestamp")
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _number(value):
    return type(value) in (float, int) and math.isfinite(value)


def _cached(key, seconds, loader):
    with _lock:
        saved = _cache.get(key)
        if saved and time.time() - saved[0] < seconds:
            return saved[1]
        try:
            result = loader()
        except Exception:
            if saved and time.time() - saved[0] < 86400:
                return {**saved[1], "stale": True}
            raise ValueError("provider_unavailable") from None
        if len(_cache) >= 128:
            del _cache[min(_cache, key=lambda k: _cache[k][0])]
        _cache[key] = (time.time(), result)
        return result


def market():
    def load():
        data = _read("https://nerkhara.com/api/v1/latest.json")
        result = []
        for key in MARKET_IDS:
            row = next((r for r in data.get("items", []) if r.get("id") == key), None)
            if not row or row.get("unit") != "IRT" or not _number(row.get("price")) or row["price"] <= 0:
                continue
            stamp = _stamp(row.get("updated_utc"))
            result.append({"id": key, "price_toman": row["price"], "updated_at": stamp,
                           "stale": row.get("stale") is True or time.time() - datetime.fromisoformat(stamp.replace("Z", "+00:00")).timestamp() > 3600})
        if not result:
            raise ValueError("empty_market")
        return {"items": result, "source": "NerkhAra", "source_url": "https://nerkhara.com/en/api/", "stale": False}
    return _cached("market", 600, load)


def _met_weather(lat, lon):
    query = urlencode({"lat": lat, "lon": lon})
    rows = _read("https://api.met.no/weatherapi/locationforecast/2.0/compact?" + query)["properties"]["timeseries"]
    readings = []
    for row in rows:
        try:
            readings.append((_stamp(row["time"]), row["data"]))
        except (KeyError, ValueError):
            continue
    if not readings:
        raise ValueError("empty_forecast")
    stamp, data = max(readings, key=lambda reading: reading[0])
    temperature = data["instant"]["details"]["air_temperature"]
    if not _number(temperature):
        raise ValueError("invalid_weather")
    symbol = next((data[key]["summary"]["symbol_code"] for key in ("next_1_hours", "next_6_hours") if key in data), "")
    code = next((code for name, code in (("thunder", 95), ("snow", 71), ("sleet", 71), ("rain", 61),
                 ("fog", 45), ("clearsky", 0), ("fair", 1)) if name in symbol), 3)
    return {"temperature": temperature, "code": code, "updated_at": stamp, "source": "MET Norway", "stale": False}


def weather(latitude, longitude, *, preview=False):
    try:
        lat, lon = float(latitude), float(longitude)
    except (ValueError, TypeError):
        raise ValueError("invalid_coordinates") from None
    if not math.isfinite(lat) or not math.isfinite(lon) or not -90 <= lat <= 90 or not -180 <= lon <= 180:
        raise ValueError("invalid_coordinates")
    # City-scale precision only; do not retain the device's exact coordinates.
    lat, lon = round(lat, 1), round(lon, 1)
    key = os.environ.get("OPEN_METEO_API_KEY", "")
    def load():
        if not key and not preview:
            return _met_weather(lat, lon)
        host = "customer-api.open-meteo.com" if key else "api.open-meteo.com"
        params = {"latitude": lat, "longitude": lon, "current": "temperature_2m,weather_code", "timezone": "GMT", "forecast_days": 1}
        if key:
            params["apikey"] = key
        row = _read("https://" + host + "/v1/forecast?" + urlencode(params)).get("current", {})
        if not _number(row.get("temperature_2m")) or type(row.get("weather_code")) is not int:
            raise ValueError("invalid_weather")
        return {"temperature": row["temperature_2m"], "code": row["weather_code"], "updated_at": _stamp(row.get("time")),
                "source": "Open-Meteo", "source_url": "https://open-meteo.com/", "stale": False}
    return _cached((lat, lon, bool(key), preview), 900, load)
