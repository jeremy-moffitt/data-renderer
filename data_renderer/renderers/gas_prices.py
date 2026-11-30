from __future__ import annotations

import csv
import math
from collections.abc import Mapping
from datetime import datetime
from pathlib import Path
from typing import Any

from data_renderer.dataset import Dataset


DATA_FILE = (
    Path(__file__).resolve().parents[2]
    / "datasets"
    / "gas_prices"
    / "U.S._All_Grades_All_Formulations_Retail_Gasoline_Prices.csv"
)
GAS_PRICE_BLUE = "#2563eb"


def _read_prices() -> list[tuple[datetime, float]]:
    with DATA_FILE.open(encoding="utf-8-sig", newline="") as csv_file:
        rows = list(csv.reader(csv_file))

    header_index = next(
        index for index, row in enumerate(rows) if row and row[0] == "Month"
    )
    prices = [
        (datetime.strptime(row[0], "%b %Y"), float(row[1]))
        for row in rows[header_index + 1 :]
        if row and row[0]
    ]
    return sorted(prices, key=lambda item: item[0])


def _load(filters: Mapping[str, str]) -> dict[str, Any]:
    del filters
    monthly_prices = _read_prices()
    prices = [price for _, price in monthly_prices]
    minimum = math.floor(min(prices) * 10) / 10
    maximum = math.ceil(max(prices) * 10) / 10
    labels = [month.strftime("%b %Y") for month, _ in monthly_prices]
    return {
        "id": "gas_prices",
        "name": "U.S. Gas Prices",
        "description": "Monthly U.S. retail gasoline prices in dollars per gallon.",
        "filters": [],
        "chart": {
            "title": "U.S. Retail Gasoline Prices",
            "xAxis": {"label": "Month"},
            "yAxis": {
                "label": "Price (U.S. dollars per gallon)",
                "min": minimum,
                "max": maximum,
            },
            "labels": labels,
            "series": [
                {
                    "name": "Gasoline price",
                    "color": GAS_PRICE_BLUE,
                    "values": prices,
                    "pointLabels": [
                        f"{month:%b %Y}: ${price:.3f} per gallon"
                        for month, price in monthly_prices
                    ],
                }
            ],
        },
    }


gas_prices_dataset = Dataset(
    id="gas_prices",
    name="U.S. Gas Prices",
    description="Monthly U.S. retail gasoline prices in dollars per gallon.",
    loader=_load,
)
