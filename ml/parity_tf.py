"""
Framework parity check: train the same heteroscedastic MLP in TensorFlow/Keras and compare held-out error with the
PyTorch result from ml/forecast.py. If the two frameworks agree, the gain over the baselines is a property of the
data and the architecture, not of one library's defaults.

Needs the split saved by forecast.py (ml/_split.npz).   Run: .venv/bin/python ml/parity_tf.py
"""
import os
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
import numpy as np
import tensorflow as tf
from pathlib import Path

d = np.load(Path(__file__).resolve().parent / "_split.npz")
Z, Y, tr, va, te = d["Z"], d["Y"], d["tr"], d["va"], d["te"]


def nll(y, out):
    mu, ls = out[:, 0], tf.clip_by_value(out[:, 1], -4.0, 1.5)
    return tf.reduce_mean(ls + 0.5 * tf.square((y - mu) / tf.exp(ls)))


preds = []
for seed in range(5):
    tf.keras.utils.set_random_seed(seed)
    m = tf.keras.Sequential([
        tf.keras.layers.Input((Z.shape[1],)),
        tf.keras.layers.Dense(48, activation="gelu"), tf.keras.layers.Dropout(0.10),
        tf.keras.layers.Dense(24, activation="gelu"), tf.keras.layers.Dense(2),
    ])
    m.compile(optimizer=tf.keras.optimizers.AdamW(3e-3, weight_decay=1e-2), loss=nll)
    m.fit(Z[tr], Y[tr], validation_data=(Z[va], Y[va]), epochs=300, batch_size=512, verbose=0,
          callbacks=[tf.keras.callbacks.EarlyStopping(patience=30, restore_best_weights=True)])
    preds.append(m.predict(Z[te], verbose=0)[:, 0])
rmse_tf = float(np.sqrt(np.mean((np.mean(preds, 0) - Y[te]) ** 2)))
rmse_torch, rmse_naive = float(d["mlp_rmse"]), float(d["naive_rmse"])
print(f"held-out RMSE of log-vol   naive {rmse_naive:.4f}   PyTorch MLP {rmse_torch:.4f}   TensorFlow MLP {rmse_tf:.4f}")
print(f"|TF - PyTorch| = {abs(rmse_tf - rmse_torch):.4f}  ({abs(rmse_tf - rmse_torch) / rmse_torch:.1%} of the PyTorch error)")
ok = abs(rmse_tf - rmse_torch) / rmse_torch < 0.05 and rmse_tf < rmse_naive
print("PARITY OK" if ok else "PARITY FAILED")
raise SystemExit(0 if ok else 1)
