import argparse
import pickle
from pathlib import Path

import cv2
import numpy as np
from sklearn.metrics import classification_report, confusion_matrix
from tensorflow.keras.models import load_model


IMG_SIZE = 128


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Evaluate Pneumonia model on labeled image folders.")
    parser.add_argument("--normal-dir", required=True, help="Folder containing NORMAL images")
    parser.add_argument("--pneumonia-dir", required=True, help="Folder containing PNEUMONIA images")
    parser.add_argument("--threshold", type=float, default=0.5, help="Decision threshold (default: 0.5)")
    parser.add_argument("--model", default="model.h5", help="Path to model.h5")
    parser.add_argument("--pca", default="pca.pkl", help="Path to pca.pkl")
    return parser.parse_args()


def list_images(directory: Path) -> list[Path]:
    patterns = ["*.jpg", "*.jpeg", "*.png", "*.jfif", "*.bmp", "*.tif", "*.tiff"]
    files: list[Path] = []
    for pattern in patterns:
        files.extend(directory.rglob(pattern))
    return sorted(files)


def preprocess(image_path: Path) -> np.ndarray | None:
    image_bytes = image_path.read_bytes()
    decoded = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
    if decoded is None:
        return None

    resized = cv2.resize(decoded, (IMG_SIZE, IMG_SIZE))
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
    normalized = gray / 255.0
    return normalized.reshape(-1)


def load_dataset(normal_dir: Path, pneumonia_dir: Path) -> tuple[np.ndarray, np.ndarray, list[Path]]:
    normal_images = list_images(normal_dir)
    pneumonia_images = list_images(pneumonia_dir)

    x_rows: list[np.ndarray] = []
    y_rows: list[int] = []
    source_paths: list[Path] = []

    for img in normal_images:
        arr = preprocess(img)
        if arr is None:
            continue
        x_rows.append(arr)
        y_rows.append(0)
        source_paths.append(img)

    for img in pneumonia_images:
        arr = preprocess(img)
        if arr is None:
            continue
        x_rows.append(arr)
        y_rows.append(1)
        source_paths.append(img)

    if not x_rows:
        raise ValueError("No valid images found in provided folders.")

    return np.stack(x_rows, axis=0), np.array(y_rows, dtype=int), source_paths


def main() -> None:
    args = parse_args()

    model_path = Path(args.model)
    pca_path = Path(args.pca)
    normal_dir = Path(args.normal_dir)
    pneumonia_dir = Path(args.pneumonia_dir)

    if not model_path.exists() or not pca_path.exists():
        raise FileNotFoundError("model.h5 or pca.pkl not found.")
    if not normal_dir.exists() or not pneumonia_dir.exists():
        raise FileNotFoundError("Normal/Pneumonia directory path not found.")

    model = load_model(model_path)
    with pca_path.open("rb") as f:
        pca = pickle.load(f)

    x, y_true, paths = load_dataset(normal_dir, pneumonia_dir)
    x_pca = pca.transform(x)

    probs = model.predict(x_pca, verbose=0).reshape(-1)
    y_pred = (probs >= args.threshold).astype(int)

    print(f"Total samples: {len(y_true)}")
    print(f"Normal samples: {(y_true == 0).sum()}")
    print(f"Pneumonia samples: {(y_true == 1).sum()}")
    print()

    print("Confusion Matrix [ [TN, FP], [FN, TP] ]:")
    print(confusion_matrix(y_true, y_pred, labels=[0, 1]))
    print()

    print("Classification Report:")
    print(classification_report(y_true, y_pred, target_names=["NORMAL", "PNEUMONIA"], digits=4))

    print("Sample predictions (first 15):")
    for idx in range(min(15, len(paths))):
        pred_label = "PNEUMONIA" if y_pred[idx] == 1 else "NORMAL"
        true_label = "PNEUMONIA" if y_true[idx] == 1 else "NORMAL"
        print(f"{paths[idx].name:30s} true={true_label:10s} pred={pred_label:10s} prob={float(probs[idx]):.6f}")


if __name__ == "__main__":
    main()