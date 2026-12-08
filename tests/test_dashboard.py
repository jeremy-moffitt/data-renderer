from __future__ import annotations

import csv
import json
import tempfile
import unittest
from datetime import datetime, timedelta
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from app import create_app
from data_renderer.renderers.crypto_prices import CryptoPriceHistory


class DashboardApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = create_app().test_client()

    def test_dataset_list_includes_presidential_elections(self) -> None:
        response = self.client.get("/api/datasets")

        self.assertEqual(response.status_code, 200)
        dataset_ids = [dataset["id"] for dataset in response.json]
        self.assertIn("us_presidential_elections", dataset_ids)
        self.assertIn("nba_games", dataset_ids)
        self.assertIn("us_cities_temps", dataset_ids)
        self.assertIn("gas_prices", dataset_ids)
        self.assertIn("book_sales", dataset_ids)

    def test_book_sales_excludes_rows_with_blank_book_names(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            data_file = Path(temp_dir) / "books.csv"
            with data_file.open("w", encoding="utf-8", newline="") as csv_file:
                csv.writer(csv_file).writerows(
                    [
                        [
                            "index",
                            "Publishing Year",
                            "Book_ratings_count",
                            "Author",
                            "Book Name",
                            "Publisher ",
                        ],
                        [
                            "0",
                            "2015.0",
                            "120",
                            "A Very Long Author Name That Exceeds The Fifty Character Limit",
                            "Example Book",
                            "Example Press",
                        ],
                        ["1", "2016.0", "10", "Example Author", "", "Example Press"],
                        ["2", "2017.0", "11", "Example Author", "   ", "Example Press"],
                    ]
                )
            with patch(
                "data_renderer.renderers.book_sales.DATA_FILE",
                data_file,
            ):
                response = self.client.get("/api/datasets/book_sales")

        self.assertEqual(response.status_code, 200)
        payload = response.json
        self.assertEqual(payload["filters"], [])
        self.assertEqual(
            payload["table"]["columns"],
            [
                {"key": "Book Name", "label": "Book Name", "type": "text"},
                {"key": "index", "label": "index", "type": "number"},
                {
                    "key": "Publishing Year",
                    "label": "Publishing Year",
                    "type": "number",
                },
                {
                    "key": "Book_ratings_count",
                    "label": "Book_ratings_count",
                    "type": "number",
                },
                {"key": "Author", "label": "Author", "type": "text"},
                {"key": "Publisher", "label": "Publisher", "type": "text"},
            ],
        )
        self.assertEqual(
            payload["table"]["rows"],
            [
                {
                    "index": "0",
                    "Publishing Year": "2015",
                    "Book_ratings_count": "120",
                    "Author": (
                        "A Very Long Author Name That Exceeds The Fifty Character Limit"
                    ),
                    "Book Name": "Example Book",
                    "Publisher": "Example Press",
                }
            ],
        )

    def test_national_chart_has_expected_years_and_party_series(self) -> None:
        response = self.client.get("/api/datasets/us_presidential_elections")

        self.assertEqual(response.status_code, 200)
        payload = response.json
        self.assertEqual(payload["chart"]["labels"], [str(year) for year in range(1976, 2025, 4)])
        self.assertEqual(
            [series["name"] for series in payload["chart"]["series"]],
            ["Democrat", "Republican", "Libertarian", "Other"],
        )
        self.assertEqual(payload["filters"][0]["value"], "UNITED_STATES")
        for year_index in range(len(payload["chart"]["labels"])):
            share_sum = sum(
                series["values"][year_index] for series in payload["chart"]["series"]
            )
            self.assertLess(abs(share_sum - 1.0), 0.001)

    def test_state_filter_returns_state_specific_shares(self) -> None:
        national_response = self.client.get(
            "/api/datasets/us_presidential_elections"
        )
        response = self.client.get(
            "/api/datasets/us_presidential_elections?location=CALIFORNIA"
        )

        self.assertEqual(response.status_code, 200)
        payload = response.json
        self.assertIn("California", payload["chart"]["title"])
        self.assertEqual(payload["filters"][0]["value"], "CALIFORNIA")
        self.assertNotEqual(
            payload["chart"]["series"][0]["values"],
            national_response.json["chart"]["series"][0]["values"],
        )

    def test_invalid_location_is_a_client_error(self) -> None:
        response = self.client.get(
            "/api/datasets/us_presidential_elections?location=NOT_A_STATE"
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("Unknown location", response.json["error"])

    def test_nba_chart_uses_selected_team_and_season_year(self) -> None:
        data_file = (
            Path(__file__).resolve().parents[1]
            / "datasets"
            / "nba_games"
            / "Games.csv"
        )
        with data_file.open(encoding="utf-8-sig", newline="") as csv_file:
            game = next(csv.DictReader(csv_file))

        game_date = datetime.fromisoformat(game["gameDateTimeEst"])
        season_year = str(game_date.year + (game_date.month >= 7))
        response = self.client.get(
            "/api/datasets/nba_games",
            query_string={"team": game["hometeamId"], "year": season_year},
        )

        self.assertEqual(response.status_code, 200)
        payload = response.json
        chart = payload["chart"]
        game_index = chart["labels"].index(game_date.strftime("%Y-%m-%d"))
        self.assertEqual(payload["filters"][0]["value"], game["hometeamId"])
        self.assertEqual(payload["filters"][1]["value"], season_year)
        self.assertEqual(chart["series"][0]["values"][game_index], int(game["homeScore"]))
        self.assertIn(game["awayteamName"], chart["series"][0]["pointLabels"][game_index])

    def test_invalid_nba_team_is_a_client_error(self) -> None:
        response = self.client.get(
            "/api/datasets/nba_games?team=NOT_A_TEAM"
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("Unknown NBA team", response.json["error"])

    def test_city_temperature_chart_uses_selected_city(self) -> None:
        response = self.client.get(
            "/api/datasets/us_cities_temps?city=BIRMINGHAM,AL"
        )

        self.assertEqual(response.status_code, 200)
        payload = response.json
        chart = payload["chart"]
        self.assertEqual(payload["filters"][0]["value"], "BIRMINGHAM,AL")
        self.assertEqual(chart["labels"], [
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December",
        ])
        self.assertEqual(chart["series"][0]["values"], [
            81, 83, 89, 92, 99, 106, 107, 105, 102, 94, 85, 80,
        ])
        self.assertEqual(chart["yAxis"]["label"], "Temperature (°F)")
        self.assertIn("Birmingham, AL", chart["title"])

    def test_missing_month_is_returned_as_null(self) -> None:
        response = self.client.get(
            "/api/datasets/us_cities_temps?city=SACRAMENTO,CA"
        )

        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json["chart"]["series"][0]["values"][4])

    def test_invalid_temperature_city_is_a_client_error(self) -> None:
        response = self.client.get(
            "/api/datasets/us_cities_temps?city=NOT_A_CITY"
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("Unknown city", response.json["error"])

    def test_gas_prices_chart_is_chronological_and_uses_dollars_per_gallon(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            data_file = Path(temp_dir) / "gas_prices.csv"
            with data_file.open("w", encoding="utf-8", newline="") as csv_file:
                csv.writer(csv_file).writerows(
                    [
                        ["U.S. All Grades All Formulations Retail Gasoline Prices"],
                        ["https://example.test/gas-prices"],
                        ["Test fixture metadata"],
                        ["Data source: test fixture"],
                        [
                            "Month",
                            "U.S. All Grades All Formulations Retail Gasoline Prices  "
                            "Dollars per Gallon",
                        ],
                        ["Aug 2024", "3.8"],
                        ["Jul 2024", "3.5"],
                        ["Jun 2024", "3.6"],
                    ]
                )
            with patch(
                "data_renderer.renderers.gas_prices.DATA_FILE",
                data_file,
            ):
                response = self.client.get("/api/datasets/gas_prices")

        self.assertEqual(response.status_code, 200)
        chart = response.json["chart"]
        self.assertEqual(chart["labels"], ["Jun 2024", "Jul 2024", "Aug 2024"])
        self.assertEqual(chart["series"][0]["values"], [3.6, 3.5, 3.8])
        self.assertIn("dollars per gallon", chart["yAxis"]["label"])
        self.assertEqual(response.json["filters"], [])

    def test_unknown_dataset_is_not_found(self) -> None:
        response = self.client.get("/api/datasets/not_registered")

        self.assertEqual(response.status_code, 404)

    def test_crypto_prices_use_required_coins_and_usd(self) -> None:
        prices = {
            "bitcoin": {"usd": 60000},
            "ethereum": {"usd": 3000},
            "usd-coin": {"usd": 1},
            "tether": {"usd": 1},
        }
        with patch(
            "data_renderer.renderers.crypto_prices.urlopen",
            return_value=BytesIO(json.dumps(prices).encode("utf-8")),
        ) as open_url:
            response = self.client.get("/api/renderers/crypto-prices")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [(price["id"], price["usd"]) for price in response.json["prices"]],
            [
                ("bitcoin", 60000),
                ("ethereum", 3000),
                ("usd-coin", 1),
                ("tether", 1),
            ],
        )
        request = open_url.call_args.args[0]
        self.assertEqual(
            request.full_url,
            "https://api.coingecko.com/api/v3/simple/price"
            "?ids=bitcoin%2Cethereum%2Cusd-coin%2Ctether&vs_currencies=usd",
        )
        self.assertEqual(open_url.call_args.kwargs["timeout"], 10)

    def test_crypto_prices_are_sampled_once_per_minute_and_history_expires(self) -> None:
        from datetime import timezone

        start = datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc)
        calls = []
        snapshot = {
            "updatedAt": start.isoformat(),
            "prices": [
                {"id": coin_id, "name": coin_id, "usd": 1.0}
                for coin_id in ("bitcoin", "ethereum", "usd-coin", "tether")
            ],
        }

        def load_snapshot():
            calls.append(None)
            return snapshot

        history = CryptoPriceHistory(loader=load_snapshot)
        first = history._load_at(start)
        cached = history._load_at(start.replace(second=59))
        refreshed = history._load_at(start.replace(minute=1))
        expired = history._load_at(start + timedelta(hours=1, seconds=1))

        self.assertEqual(len(first["history"]), 1)
        self.assertEqual(cached["updatedAt"], first["updatedAt"])
        self.assertEqual(len(refreshed["history"]), 2)
        self.assertEqual(len(expired["history"]), 2)
        self.assertEqual(len(calls), 3)
        self.assertGreaterEqual(
            datetime.fromisoformat(expired["history"][0]["timestamp"]),
            start + timedelta(seconds=1),
        )

    def test_crypto_prices_report_invalid_api_data(self) -> None:
        with patch(
            "data_renderer.renderers.crypto_prices.urlopen",
            return_value=BytesIO(b'{"bitcoin":{"usd":60000}}'),
        ):
            response = self.client.get("/api/renderers/crypto-prices")

        self.assertEqual(response.status_code, 502)
        self.assertIn("Ethereum", response.json["error"])


if __name__ == "__main__":
    unittest.main()
