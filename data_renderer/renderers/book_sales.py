from __future__ import annotations

import csv
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from data_renderer.dataset import Dataset


DATA_FILE = (
    Path(__file__).resolve().parents[2]
    / "datasets"
    / "book_sales"
    / "Books_Data_Clean.csv"
)
NUMERIC_COLUMNS = {
    "index",
    "Publishing Year",
    "Book_average_rating",
    "Book_ratings_count",
    "gross sales",
    "publisher revenue",
    "sale price",
    "sales rank",
    "units sold",
}


def _read_books() -> tuple[list[dict[str, str | None]], list[dict[str, str]]]:
    with DATA_FILE.open(encoding="utf-8-sig", newline="") as csv_file:
        reader = csv.DictReader(csv_file)
        if reader.fieldnames is None:
            raise ValueError("The book sales CSV is missing its header row.")

        source_fields = reader.fieldnames
        columns = [
            {
                "key": field.strip(),
                "label": field.strip(),
                "type": "number" if field.strip() in NUMERIC_COLUMNS else "text",
            }
            for field in source_fields
        ]
        columns.sort(key=lambda column: column["key"] != "Book Name")
        rows = [
            {
                field.strip(): _normalize_value(field.strip(), row.get(field))
                for field in source_fields
            }
            for row in reader
            if (row.get("Book Name") or "").strip()
        ]
    return columns, rows


def _normalize_value(field: str, raw_value: str | None) -> str | None:
    value = (raw_value or "").strip()
    if not value:
        return None
    if field == "Publishing Year":
        try:
            year = float(value)
        except ValueError:
            return value
        if year.is_integer():
            return f"{year:.0f}"
    return value


def _load(filters: Mapping[str, str]) -> dict[str, Any]:
    del filters
    columns, rows = _read_books()
    return {
        "id": "book_sales",
        "name": "Book Sales",
        "description": (
            "Book publishing, ratings, revenue, price, sales rank, and units sold."
        ),
        "filters": [],
        "table": {
            "title": "Book Sales",
            "columns": columns,
            "rows": rows,
        },
    }


book_sales_dataset = Dataset(
    id="book_sales",
    name="Book Sales",
    description="Book details, ratings, and sales data.",
    loader=_load,
)
