from flask import Flask, request, jsonify
import numpy as np
import cv2
import pickle
from tensorflow.keras.models import load_model
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

model = load_model("model.h5")

with open("pca.pkl", "rb") as f:
    pca = pickle.load(f)

IMG_SIZE = 128

@app.route('/predict', methods=['POST'])
@app.route('/api/predict', methods=['POST'])
def predict():
    if 'image' not in request.files:
        return jsonify({"error": "image file is required"}), 400

    file = request.files['image']

    img = cv2.imdecode(np.frombuffer(file.read(), np.uint8), cv2.IMREAD_COLOR)

    if img is None:
        return jsonify({"error": "invalid image data"}), 400

    img = cv2.resize(img, (IMG_SIZE, IMG_SIZE))
    img = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    img = img / 255.0
    img = img.reshape(1, -1)

    img = pca.transform(img)

    pneumonia_probability = float(model.predict(img, verbose=0)[0][0])
    pneumonia_probability = max(0.0, min(pneumonia_probability, 1.0))

    is_pneumonia = pneumonia_probability >= 0.5
    result = "PNEUMONIA" if is_pneumonia else "NORMAL"
    disease = "Pneumonia" if is_pneumonia else "Normal"

    # Confidence represents certainty of the predicted class.
    confidence = pneumonia_probability if is_pneumonia else (1.0 - pneumonia_probability)
    confidence_pct = confidence * 100.0

    risk_score = pneumonia_probability * 100.0
    if risk_score >= 75:
        level = "High"
    elif risk_score >= 40:
        level = "Medium"
    else:
        level = "Low"

    return jsonify({
        "disease": disease,
        "level": level,
        "confidence": confidence_pct,
        "prediction": result,
        "confidence_score": confidence_pct,
        "pneumonia_probability": risk_score
    })

if __name__ == '__main__':
    app.run(debug=True)