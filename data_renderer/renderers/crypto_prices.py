from __future__ import annotations

import json
import math
import threading
from collections.abc import Callable
from datetime import datetime, timezone
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from typing import TypedDict


API_URL = "https://api.coingecko.com/api/v3/simple/price"
REFRESH_INTERVAL_SECONDS = 60
HISTORY_WINDOW_SECONDS = 60 * 60
COINS = (
    ("bitcoin", "Bitcoin"),
    ("ethereum", "Ethereum"),
    ("usd-coin", "USD Coin"),
    ("tether", "Tether"),
)


class CoinPrice(TypedDict):
    id: str
    name: str
    usd: float


class PriceSnapshot(TypedDict):
    updatedAt: str
    prices: list[CoinPrice]


class PriceHistoryPoint(TypedDict):
    timestamp: str
    prices: dict[str, float]


class CryptoPricesResponse(PriceSnapshot):
    history: list[PriceHistoryPoint]


def load_crypto_prices() -> PriceSnapshot:
    query = urlencode(
        {
            "ids": ",".join(coin_id for coin_id, _ in COINS),
            "vs_currencies": "usd",
        }
    )
    request = Request(f"{API_URL}?{query}", headers={"Accept": "application/json"})
    with urlopen(request, timeout=10) as response:
        payload = json.loads(response.read())

    if not isinstance(payload, dict):
        raise ValueError("CoinGecko returned an invalid price response.")

    prices: list[CoinPrice] = []
    for coin_id, name in COINS:
        coin_data = payload.get(coin_id)
        price = coin_data.get("usd") if isinstance(coin_data, dict) else None
        if (
            isinstance(price, bool)
            or not isinstance(price, (int, float))
            or not math.isfinite(price)
        ):
            raise ValueError(f"CoinGecko did not return a valid USD price for {name}.")
        prices.append({"id": coin_id, "name": name, "usd": float(price)})

    return {
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "prices": prices,
    }


class CryptoPriceHistory:
    def __init__(
        self,
        loader: Callable[[], PriceSnapshot] = load_crypto_prices,
    ) -> None:
        self._loader = loader
        self._lock = threading.Lock()
        self._updated_at: datetime | None = None
        self._prices: list[CoinPrice] = []
        self._history: list[PriceHistoryPoint] = []

    def load(self) -> CryptoPricesResponse:
        return self._load_at(datetime.now(timezone.utc))

    def _load_at(self, now: datetime) -> CryptoPricesResponse:
        with self._lock:
            if (
                self._updated_at is None
                or (now - self._updated_at).total_seconds()
                >= REFRESH_INTERVAL_SECONDS
            ):
                snapshot = self._loader()
                self._prices = snapshot["prices"]
                self._updated_at = now
                self._history.append(
                    {
                        "timestamp": now.isoformat(),
                        "prices": {
                            price["id"]: price["usd"] for price in self._prices
                        },
                    }
                )

            cutoff = now.timestamp() - HISTORY_WINDOW_SECONDS
            self._history = [
                point
                for point in self._history
                if datetime.fromisoformat(point["timestamp"]).timestamp() >= cutoff
            ]
            return {
                "updatedAt": self._updated_at.isoformat(),
                "prices": self._prices,
                "history": list(self._history),
            }
