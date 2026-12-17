"""Régression robuste du délai (minutes), export portable JSON, sans scikit-learn."""
from pathlib import Path
import json
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
DATE_FORMAT = "%Y-%m-%d %H:%M:%S"
CUTOFF = pd.Timestamp("2000-10-08")
VALIDATION = pd.Timestamp("2000-09-20")

def load():
    df = pd.read_csv(ROOT / "data/delivery_sh.csv",
                     usecols=["lat", "lng", "accept_time", "delivery_time"])
    start = pd.to_datetime("2000-" + df.accept_time, format=DATE_FORMAT, errors="coerce")
    end = pd.to_datetime("2000-" + df.delivery_time, format=DATE_FORMAT, errors="coerce")
    df["duration"] = (end - start).dt.total_seconds() / 60
    df["minute"] = start.dt.hour * 60 + start.dt.minute
    df["start"], df["end"] = start, end
    return df.loc[df.duration.ge(0), ["lat","lng","minute","duration","start","end"]].copy()

def keys(df, cell, interval):
    # Origine fixe, indépendante du jeu de test.
    lat = np.floor((df.lat - 30) / cell).fillna(-999999).astype("int64")
    lng = np.floor((df.lng - 120) / cell).fillna(-999999).astype("int64")
    time = (df.minute // interval).astype("int64")
    return pd.DataFrame({"a":lat,"b":lng,"t":time}, index=df.index)

def fit(df, cell, interval, minimum=20):
    x = keys(df,cell,interval)
    x["y"] = df.duration
    model = {"cell":cell, "interval":interval, "minimum":minimum,
             "global":float(df.duration.median()), "groups":{}}
    for name, columns in [("time",["t"]),("zone",["a","b"]),("zone_time",["a","b","t"])]:
        stats = x.groupby(columns).y.agg(["median","size"])
        # Utiliser un groupe seulement si suffisamment d'observations.
        stats = stats.loc[stats["size"].ge(minimum), "median"]
        model["groups"][name] = {":".join(map(str,k if isinstance(k,tuple) else (k,))):float(v)
                                 for k,v in stats.items()}
    return model

def predict(model, df):
    x = keys(df,model["cell"], model["interval"])
    groups = model["groups"]
    a,b,t=(x[c].astype(str) for c in ["a","b","t"])
    return (a.str.cat(b,sep=":").str.cat(t,sep=":").map(groups["zone_time"])
            .fillna(a.str.cat(b,sep=":").map(groups["zone"]))
            .fillna(t.map(groups["time"])).fillna(model["global"]))

def main():
    df = load()
    inner_train = df[df.end.lt(VALIDATION)]
    valid = df[df.start.ge(VALIDATION) & df.end.lt(CUTOFF)]
    candidates=[]
    for cell,interval in [(0.01,60),(0.02,60),(0.04,120),(0.02,30)]:
        model = fit(inner_train,cell,interval)
        mae = float((valid.duration-predict(model,valid)).abs().mean())
        candidates.append((mae,cell,interval))
        print(f"Validation {cell} / {interval} : {mae:.3f} min",flush=True)
    _,cell,interval=min(candidates)
    train=df[df.end.lt(CUTOFF)]
    test=df[df.start.ge(CUTOFF)]
    model=fit(train,cell,interval)
    baseline=float((test.duration-model["global"]).abs().mean())
    mae=float((test.duration-predict(model,test)).abs().mean())
    report=dict(train=len(train),test=len(test),validation=len(valid),
                cutoff="10-08",mae=mae,baseline=baseline,
                improvement=100*(1-mae/baseline),cell=cell,interval=interval,
                validation_candidates=[dict(mae=v,cell=c,interval=i) for v,c,i in candidates])
    model["metrics"]=report
    (ROOT/"models").mkdir(exist_ok=True)
    (ROOT/"models/modele_portable.json").write_text(json.dumps(model,separators=(",",":")),encoding="utf-8")
    (ROOT/"results/resultats_portable.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps(report,indent=2),flush=True)

if __name__=="__main__":
    main()
