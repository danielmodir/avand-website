"""Refresh the same-origin public widget snapshot for the static site."""

import json
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "frontend/assets/data/public-widgets.json"
MARKET_IDS = ("usd", "eur", "silver-999", "gold-18k")
AGENT = "Toojibee/1.0 (https://github.com/danielmodir/avand-website)"


def fetch(url):
    with urlopen(Request(url, headers={"User-Agent": AGENT, "Accept": "application/json"}), timeout=12) as result:
        body = result.read(1024 * 1024 + 1)
    if len(body) > 1024 * 1024:
        raise ValueError("provider response too large")
    return json.loads(body)


def timestamp(raw):
    stamp = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    if stamp.tzinfo is None:
        stamp = stamp.replace(tzinfo=timezone.utc)
    return stamp.astimezone(timezone.utc)


def market_data():
    raw = fetch("https://nerkhara.com/api/v1/latest.json")
    rows = {}
    for row in raw["items"]:
        price = row.get("price")
        symbol = row.get("id")
        if symbol not in MARKET_IDS or row.get("unit") != "IRT" or type(price) not in (int, float):
            continue
        if not math.isfinite(price) or price <= 0:
            continue
        rows[symbol] = {"id": symbol, "price_toman": price, "updated_at": timestamp(row["updated_utc"]).isoformat(),
                        "stale": row.get("stale") is True}
    if "usd" not in rows:
        raise ValueError("USD unavailable")
    return {"items": [rows[key] for key in MARKET_IDS if key in rows], "source": "NerkhAra"}


def forecast_reading(record):
    data = record["data"]
    temperature = data["instant"]["details"]["air_temperature"]
    if type(temperature) not in (int, float) or not math.isfinite(temperature):
        raise ValueError("temperature unavailable")
    symbol = next((data[key]["summary"]["symbol_code"] for key in ("next_1_hours", "next_6_hours") if key in data), "")
    code = next((code for name, code in (("thunder", 95), ("snow", 71), ("sleet", 71), ("rain", 61),
                 ("fog", 45), ("clearsky", 0), ("fair", 1)) if name in symbol), 3)
    return {"temperature": temperature, "code": code, "updated_at": timestamp(record["time"]).isoformat()}


def weather_data():
    raw = fetch("https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=35.6892&lon=51.3890")
    now = datetime.now(timezone.utc)
    rows = [forecast_reading(record) for record in raw["properties"]["timeseries"]
            if now - timedelta(hours=2) <= timestamp(record["time"]) <= now + timedelta(hours=48)]
    if not rows:
        raise ValueError("empty forecast")
    current = next((row for row in reversed(rows) if timestamp(row["updated_at"]) <= now), rows[0])
    return {**current, "source": "MET Norway", "forecast": rows}


def main():
    saved = json.loads(TARGET.read_text(encoding="utf-8")) if TARGET.exists() else {}
    for key, provider in (("market", market_data), ("weather", weather_data)):
        try:
            saved[key] = provider()
            print(f"Refreshed {key}")
        except (OSError, ValueError, KeyError, TypeError) as error:
            print(f"Could not refresh {key}: {type(error).__name__}. Retaining any existing snapshot.")
    if saved:
        TARGET.write_text(json.dumps(saved, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
