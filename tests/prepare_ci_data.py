from __future__ import annotations

import argparse
import csv
from pathlib import Path


def write_csv(path: Path, fieldnames: list[str], rows: list[dict[str, str]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as csv_file:
        writer = csv.DictWriter(csv_file, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def prepare_data(data_dir: Path) -> None:
    election_rows = []
    party_votes = {
        "CALIFORNIA": {
            "DEMOCRAT": 600,
            "REPUBLICAN": 300,
            "LIBERTARIAN": 50,
            "OTHER": 50,
        },
        "ALABAMA": {
            "DEMOCRAT": 300,
            "REPUBLICAN": 600,
            "LIBERTARIAN": 50,
            "OTHER": 50,
        },
    }
    for year in range(1976, 2025, 4):
        for state, parties in party_votes.items():
            for party, votes in parties.items():
                election_rows.append(
                    {
                        "year": str(year),
                        "state": state,
                        "party_simplified": party,
                        "candidatevotes": str(votes),
                        "totalvotes": "1000",
                    }
                )
    write_csv(
        data_dir / "us_presidential_elections" / "1976-2024-president.csv",
        ["year", "state", "party_simplified", "candidatevotes", "totalvotes"],
        election_rows,
    )

    write_csv(
        data_dir / "nba_games" / "Games.csv",
        [
            "gameDateTimeEst",
            "hometeamId",
            "awayteamId",
            "hometeamCity",
            "hometeamName",
            "awayteamCity",
            "awayteamName",
            "homeScore",
            "awayScore",
        ],
        [
            {
                "gameDateTimeEst": "2024-01-15T19:00:00",
                "hometeamId": "1",
                "awayteamId": "2",
                "hometeamCity": "Home",
                "hometeamName": "Team",
                "awayteamCity": "Away",
                "awayteamName": "Rivals",
                "homeScore": "102",
                "awayScore": "98",
            }
        ],
    )

    write_csv(
        data_dir
        / "us_cities_temps"
        / "Highest temperature on record through 2015 by US City.csv",
        [
            "CITY",
            "JAN",
            "FEB",
            "MAR",
            "APR",
            "MAY",
            "JUN",
            "JUL",
            "AUG",
            "SEP",
            "OCT",
            "NOV",
            "DEC",
        ],
        [
            {
                "CITY": "BIRMINGHAM,AL",
                "JAN": "81",
                "FEB": "83",
                "MAR": "89",
                "APR": "92",
                "MAY": "99",
                "JUN": "106",
                "JUL": "107",
                "AUG": "105",
                "SEP": "102",
                "OCT": "94",
                "NOV": "85",
                "DEC": "80",
            },
            {
                "CITY": "SACRAMENTO,CA",
                "JAN": "70",
                "FEB": "75",
                "MAR": "82",
                "APR": "90",
                "MAY": "",
                "JUN": "105",
                "JUL": "110",
                "AUG": "108",
                "SEP": "105",
                "OCT": "95",
                "NOV": "80",
                "DEC": "72",
            },
        ],
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--data-dir",
        type=Path,
        required=True,
        help="Directory where the test CSVs should be written",
    )
    prepare_data(parser.parse_args().data_dir)
