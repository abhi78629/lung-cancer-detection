import pickle
from pathlib import Path

import numpy as np
from tensorflow.keras.models import load_model


ROOT = Path(__file__).resolve().parent
MODEL_PATH = ROOT / "model.h5"
PCA_PATH = ROOT / "pca.pkl"


def classify(probability: float) -> str:
    return "PNEUMONIA" if probability >= 0.5 else "NORMAL"


def confidence_of_predicted_class(probability: float) -> float:
    return (probability if probability >= 0.5 else (1.0 - probability)) * 100.0


def main() -> None:
    if not MODEL_PATH.exists() or not PCA_PATH.exists():
        print("Missing model.h5 or pca.pkl in project root.")
        return

    model = load_model(MODEL_PATH)
    with PCA_PATH.open("rb") as f:
        pca = pickle.load(f)

    samples = {
        "all_black": np.zeros((128 * 128,), dtype=float),
        "all_white": np.ones((128 * 128,), dtype=float),
        "mid_gray": np.full((128 * 128,), 0.5, dtype=float),
    }

    rng = np.random.default_rng(42)
    samples["noise_1"] = rng.random(128 * 128)
    samples["noise_2"] = rng.random(128 * 128)

    x = np.stack(list(samples.values()), axis=0)
    x_pca = pca.transform(x)
    raw = model.predict(x_pca, verbose=0).reshape(-1)

    print("Model input shape:", model.input_shape)
    print("Model output shape:", model.output_shape)
    print("PCA output shape:", x_pca.shape)
    print()

    labels = list(samples.keys())
    for name, prob in zip(labels, raw):
        prob = float(max(0.0, min(1.0, prob)))
        print(
            f"{name:10s} -> prob={prob:.6f} class={classify(prob):10s} conf={confidence_of_predicted_class(prob):6.2f}%"
        )

    spread = float(np.max(raw) - np.min(raw))
    print()
    print(f"Prediction spread (max-min): {spread:.6f}")
    if spread < 1e-3:
        print("WARNING: outputs are almost constant. Model may be collapsed or preprocessing mismatched.")


if __name__ == "__main__":
    main()