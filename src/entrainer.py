from pathlib import Path

import joblib
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error

ROOT = Path(__file__).resolve().parents[1]

def main():
    data = pd.read_csv(ROOT / "data/delivery_sh.csv",
                       usecols=["accept_time", "delivery_time", "lat", "lng"])
    def dates(column):
        return pd.to_datetime("2000-" + data[column], format="%Y-%m-%d %H:%M:%S", errors="coerce")
    start, end = dates("accept_time"), dates("delivery_time")
    duration = (end - start).dt.total_seconds() / 60
    features = data[["lat", "lng"]].copy()
    features["minute_du_jour"] = start.dt.hour * 60 + start.dt.minute
    cutoff = pd.Timestamp("2000-10-08")
    train = (end < cutoff) & duration.ge(0)
    test = (start >= cutoff) & duration.ge(0)
    model = HistGradientBoostingRegressor(loss="absolute_error", max_iter=100,
                                          early_stopping=False, random_state=42)
    model.fit(features[train], duration[train])
    predictions = model.predict(features[test])
    baseline = duration[train].median()
    report = (f"Train / test : {train.sum()} / {test.sum()}\n"
              f"MAE reference : {(duration[test]-baseline).abs().mean():.4f} min\n"
              f"MAE modele : {mean_absolute_error(duration[test], predictions):.4f} min\n")
    joblib.dump(model, ROOT / "models/modele.joblib")
    (ROOT / "results/resultats.txt").write_text(report, encoding="utf-8")
    print(report)

if __name__ == "__main__":
    main()
