# Data Renderer

A Python web dashboard for exploring datasets with reusable chart and table
views. It includes U.S. presidential vote share, NBA team scoring, and book
sales data.

<img src="data-renderer-screenshot.jpg" alt="Data Renderer dashboard showing election, temperature, and pie charts" width="800">

## Run locally

Requirements: Python 3.10 or newer.

```powershell
cd data-renderer
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

### Git Bash

```bash
cd data-renderer
python -m venv .venv
source .venv/Scripts/activate
python -m pip install -r requirements.txt
python app.py
```

Open <http://127.0.0.1:5000>.

## Run with Docker

Download the dataset CSVs described below into `datasets/`, then build the
image from the repository root:

```powershell
docker build -t data-renderer .
```

Start the container, publish its port, and mount the local datasets read-only:

```powershell
docker run --rm -p 5000:5000 -v "${PWD}\datasets:/app/datasets:ro" data-renderer
```

Open <http://127.0.0.1:5000>. Dataset files are not included in the image and
are loaded when the app starts, so all five CSVs must be available in the
mounted directory. The image serves the app with Waitress; the local
development command above continues to use Flask's built-in server.

## Layouts

Use the layout buttons in the top-right corner to switch between one full-size
view, one large view above three smaller views, and a four-view quadrant view.
Use the sun and moon buttons beside the layout controls to switch between light
and dark mode. Each view has its own dataset selector and filters.

Choose **Pac-Man pie chart** under Renderers to show Pac-Man in yellow and a
contrasting 60-degree **Not Pac-Man** slice centered on the right side of the pie.
This built-in chart is independent of the dataset files and API.

Choose **U.S. Presidential Election pie chart** under Renderers to see the
national party vote shares for an election. Use its election-year dropdown to
choose a year; the latest election is selected by default.

Choose **Live cryptocurrency prices** under Renderers to see the current USD
prices for Bitcoin, Ethereum, USD Coin, and Tether. Prices refresh once per
minute from CoinGecko. A line graph below the current prices shows the samples
collected while the app is running, retaining up to the latest 60 minutes.

## Download the election data

The election CSV is not included in this repository. Download
[`1976-2024-president.csv`](https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/42MVDX)
from the Harvard Dataverse source page, then place it at:

```text
datasets/us_presidential_elections/1976-2024-president.csv
```

Create the destination folder first if it does not exist. The app expects this
exact filename and location. The `datasets/` directory is ignored by Git, so
the downloaded data will remain local and must be downloaded separately in
each clone.

## Download the NBA games data

Download `Games.csv` from the
[Historical NBA Data and Player Box Scores Kaggle dataset](https://www.kaggle.com/datasets/eoinamoore/historical-nba-data-and-player-box-scores?resource=download)
(a free Kaggle account is required), then place it at:

```text
datasets/nba_games/Games.csv
```

The source is also recorded in `datasets/nba_games/sources.txt`. Select a
team and year in the dashboard to see the franchise's points in each game,
with opponent and score details available by hovering over a point. Years use
the season-ending year, so the 1946–47 season is labeled 1947.

## Download the U.S. city temperature data

Download the CSV from the
[Record High Temperatures for US Cities in 2015 Kaggle dataset](https://www.kaggle.com/datasets/thedevastator/record-high-temperatures-for-us-cities-in-2015)
(a free Kaggle account may be required), then place it at:

```text
datasets/us_cities_temps/Highest temperature on record through 2015 by US City.csv
```

Select a city in the dashboard to see its record-high temperature for each
month. The annual maximum column is not plotted.

## Download the U.S. gas prices data

Download the monthly U.S. retail gasoline prices CSV from the
[U.S. Energy Information Administration](https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=EMM_EPM0_PTE_NUS_DPG&f=M),
then place it at:

```text
datasets/gas_prices/U.S._All_Grades_All_Formulations_Retail_Gasoline_Prices.csv
```

Select **U.S. Gas Prices** in the dashboard to view monthly prices in dollars
per gallon. The CSV's first four lines contain source metadata; the renderer
reads the month-and-price table that follows.

## Download the book sales data

Download `Books_Data_Clean.csv` from the
[Books Sales and Ratings Kaggle dataset](https://www.kaggle.com/datasets/thedevastator/books-sales-and-ratings)
(a free Kaggle account may be required), then place it at:

```text
datasets/book_sales/Books_Data_Clean.csv
```

The source is also recorded in `datasets/book_sales/sources.txt`. Select
**Book Sales** in the dashboard to search across rows, sort by any column, and
show or hide columns. The table scrolls within its available space when rows or
columns overflow.

## Data and calculations

The election CSV is the source. The dashboard uses the `party_simplified`
field, grouping its blank value into `OTHER`. Each share is a party's candidate
votes divided by total votes cast. The national view sums votes and totals
across all included states and the District of Columbia for each election year.

NBA scores come from `homeScore` and `awayScore`; games are grouped using their
team IDs so franchise relocations and name changes stay together.

Book sales rows and fields are displayed from the downloaded CSV; numeric
columns sort numerically.

The source page is recorded in `datasets/us_presidential_elections/sources.txt`.

## Add a dataset

The browser supports line-chart payloads with category labels, named colored
series, axis descriptions, and optional select filters, as well as table
payloads with typed columns and rows. To add a dataset, implement a loader
following the `Dataset` contract in `data_renderer/registry.py`, return the
appropriate payload shape, and register it in `data_renderer/registry.py`. The
dataset selector and line-chart renderer support datasets with multiple
filters.

## Tests

```powershell
python -m unittest discover -s tests -v
```

GitHub Actions runs this command for every pull request, using small generated
datasets so CI does not depend on the separately downloaded data files. To
block merges when the tests fail, configure a branch protection rule for the
default branch in GitHub **Settings → Branches** and require the **Unit tests**
status check to pass.
