from __future__ import annotations

from urllib.error import URLError

from flask import Flask, jsonify, render_template, request

from data_renderer.registry import DATASETS
from data_renderer.renderers.crypto_prices import CryptoPriceHistory


def create_app() -> Flask:
    app = Flask(__name__)
    crypto_price_history = CryptoPriceHistory()

    @app.get("/")
    def dashboard():
        return render_template("index.html")

    @app.get("/api/datasets")
    def list_datasets():
        return jsonify([dataset.metadata() for dataset in DATASETS.values()])

    @app.get("/api/renderers/crypto-prices")
    def get_crypto_prices():
        try:
            return jsonify(crypto_price_history.load())
        except (OSError, URLError, ValueError) as error:
            return jsonify({"error": str(error)}), 502

    @app.get("/api/datasets/<dataset_id>")
    def get_dataset(dataset_id: str):
        dataset = DATASETS.get(dataset_id)
        if dataset is None:
            return jsonify({"error": f"Unknown dataset: {dataset_id}"}), 404

        try:
            payload = dataset.load(request.args)
        except ValueError as error:
            return jsonify({"error": str(error)}), 400
        return jsonify(payload)

    return app


app = create_app()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
