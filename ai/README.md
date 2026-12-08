# BlueGuard AI Service

This is the BlueGuard YOLO inference interface. It loads a trained
`blueguard_best.pt` weights file when available and otherwise remains a clean
development stub.

## Run

```bash
python3 -m pip install -r requirements.txt
python3 service.py
```

The service listens on `http://localhost:8000` by default.

## Endpoints

- `GET /health` reports whether the configured model is available.
- `POST /classify` accepts `{ "imageUrl": "..." }`.

Place trained weights at `./models/blueguard_best.pt`, or set `MODEL_PATH` to
another `.pt` file. `MODEL_VERSION` optionally names the deployed weights;
otherwise the weights filename stem is used.

The service expects YOLO11s-format `.pt` weights and loads them once when the
service starts. If the file is missing or cannot be loaded, startup continues
and the service reports `unavailable`.

Successful detection responses contain:

```json
{
  "status": "available",
  "prediction": "floating_litter",
  "confidence": 0.95,
  "modelVersion": "blueguard_best",
  "modelMetadata": {
    "name": "YOLO11s",
    "architecture": "YOLO11s",
    "version": "blueguard_best",
    "weightsPath": "./models/blueguard_best.pt",
    "advisory": true
  },
  "boundingBoxes": [{"x1": 10.0, "y1": 20.0, "x2": 80.0, "y2": 90.0}],
  "detections": [
    {
      "class": "floating_litter",
      "predictedClass": "floating_litter",
      "confidence": 0.95,
      "bbox": {"x1": 10.0, "y1": 20.0, "x2": 80.0, "y2": 90.0}
    }
  ],
  "message": "Detections returned. Review by an administrator is required."
}
```

If the weights are missing, the service returns HTTP 200 with
`status: "unavailable"` and null predictions. AI confidence is advisory until
an administrator verifies the report.
