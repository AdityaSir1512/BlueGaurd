import json
import os
from pathlib import Path
from io import BytesIO
from urllib.parse import urlparse
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any


HOST = os.getenv("AI_SERVICE_HOST", "0.0.0.0")
PORT = int(os.getenv("AI_SERVICE_PORT", "8000"))
MODEL_PATH = os.getenv("MODEL_PATH", "./models/blueguard_best.pt")
MODEL_VERSION = os.getenv("MODEL_VERSION") or Path(MODEL_PATH).stem
try:
    CONFIDENCE_THRESHOLD = float(os.getenv("AI_CONFIDENCE_THRESHOLD", "0.25"))
except ValueError:
    CONFIDENCE_THRESHOLD = 0.25

model = None
model_error: str | None = None


def unavailable_response(environment: str = "MARINE_WATER") -> dict[str, Any]:
    return {
        "status": "unavailable",
        "prediction": None,
        "confidence": None,
        "modelVersion": None,
        "modelMetadata": None,
        "environment": environment,
        "aiSeverity": None,
        "advisoryAreaStatus": None,
        "verificationRecommendation": "HUMAN_REVIEW_REQUIRED",
        "boundingBoxes": [],
        "detections": [],
        "message": "No trained BlueGuard image model is configured yet. No detection was made.",
    }


def load_model() -> bool:
    global model, model_error

    if model is not None:
        return True
    if model_error is not None:
        return False

    model_file = Path(MODEL_PATH).expanduser()
    if not model_file.is_file():
        model_error = None
        return False

    try:
        from ultralytics import YOLO

        # YOLO(str(weights_path)) loads the supplied YOLO11s weights once.
        model = YOLO(str(model_file))
        model_error = None
        return True
    except Exception as error:
        model_error = f"Unable to load model: {error}"
        model = None
        return False


def download_image(image_url: str) -> Any:
    from PIL import Image

    if image_url.startswith("data:image/"):
        header, encoded = image_url.split(",", 1)
        import base64

        data = base64.b64decode(encoded)
    elif urlparse(image_url).scheme in {"http", "https"}:
        request = Request(image_url, headers={"User-Agent": "BlueGuard-AI/1.0"})
        with urlopen(request, timeout=10) as response:
            data = response.read()
        if len(data) > 15 * 1024 * 1024:
            raise ValueError("Image exceeds the 15 MB AI service limit")
    elif os.path.isfile(image_url):
        with open(image_url, "rb") as image_file:
            data = image_file.read()
        if len(data) > 15 * 1024 * 1024:
            raise ValueError("Image exceeds the 15 MB AI service limit")
    elif image_url.startswith("/"):
        backend_url = os.getenv("BLUEGUARD_BACKEND_URL", "http://localhost:5001").rstrip("/")
        request = Request(
            f"{backend_url}{image_url}",
            headers={"User-Agent": "BlueGuard-AI/1.0"},
        )
        with urlopen(request, timeout=10) as response:
            data = response.read()
        if len(data) > 15 * 1024 * 1024:
            raise ValueError("Image exceeds the 15 MB AI service limit")
    else:
        with open(image_url, "rb") as image_file:
            data = image_file.read()
        if len(data) > 15 * 1024 * 1024:
            raise ValueError("Image exceeds the 15 MB AI service limit")

    image = Image.open(BytesIO(data))
    image.verify()
    return Image.open(BytesIO(data)).convert("RGB")


def estimate_advisory_assessment(
    detections: list[dict[str, Any]],
    image_width: int,
    image_height: int,
) -> tuple[str, str]:
    if not detections:
        return "LOW", "GOOD"

    image_area = max(float(image_width) * float(image_height), 1.0)
    litter_area = 0.0
    confidence_sum = 0.0
    for detection in detections:
        bbox = detection["bbox"]
        bbox_width = max(float(bbox["x2"]) - float(bbox["x1"]), 0.0)
        bbox_height = max(float(bbox["y2"]) - float(bbox["y1"]), 0.0)
        litter_area += bbox_width * bbox_height
        confidence_sum += float(detection["confidence"])

    coverage = litter_area / image_area
    average_confidence = confidence_sum / len(detections)
    detection_count = len(detections)

    if detection_count >= 4 or coverage >= 0.25 or (coverage >= 0.12 and average_confidence >= 0.80):
        return "HIGH", "BAD"
    if detection_count >= 2 or coverage >= 0.08 or average_confidence >= 0.75:
        return "MEDIUM", "POOR"
    return "LOW", "MOD"


class AIRequestHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path == "/health":
            model_file = Path(MODEL_PATH).expanduser()
            model_status = "available" if model_file.is_file() and load_model() else "unavailable"
            payload: dict[str, Any] = {
                "status": "ok",
                "service": "blueguard-ai",
                "modelStatus": model_status,
                "modelVersion": MODEL_VERSION if model_status == "available" else None,
            }
            if model_error:
                payload["modelError"] = model_error
            self._send_json(200, payload)
            return
        self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        if self.path != "/classify":
            self._send_json(404, {"error": "Not found"})
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
            if content_length > 1_000_000:
                self._send_json(413, {"error": "Request body is too large"})
                return
            body = self.rfile.read(content_length)
            request = json.loads(body.decode("utf-8"))
            image_url = request.get("imageUrl")
            environment = request.get("environment")
            if not isinstance(image_url, str) or not image_url.strip():
                self._send_json(400, {"error": "imageUrl is required"})
                return
            if environment not in {"MARINE_WATER", "BEACH", "SHORELINE"}:
                environment = "MARINE_WATER"
        except (ValueError, json.JSONDecodeError, UnicodeDecodeError):
            self._send_json(400, {"error": "A valid JSON body is required"})
            return

        model_file = Path(MODEL_PATH).expanduser()
        if not model_file.is_file():
            self._send_json(200, unavailable_response(environment))
            return

        if not load_model():
            self._send_json(
                503,
                {
                    "status": "error",
                    "prediction": None,
                    "confidence": None,
                    "modelVersion": None,
                    "modelMetadata": None,
                    "boundingBoxes": [],
                    "detections": [],
                    "message": model_error or "The trained BlueGuard model could not be loaded.",
                },
            )
            return

        try:
            image = download_image(image_url.strip())
            results = model(image, conf=CONFIDENCE_THRESHOLD, verbose=False)
            result = results[0]
            detections: list[dict[str, Any]] = []
            bounding_boxes: list[dict[str, float]] = []

            boxes = getattr(result, "boxes", None)
            if boxes is not None:
                xyxy = boxes.xyxy.cpu().tolist()
                confidences = boxes.conf.cpu().tolist()
                for coordinates, confidence in zip(xyxy, confidences):
                    x1, y1, x2, y2 = (float(value) for value in coordinates)
                    score = round(float(confidence), 6)
                    bounding_box = {
                        "x1": round(x1, 3),
                        "y1": round(y1, 3),
                        "x2": round(x2, 3),
                        "y2": round(y2, 3),
                    }
                    bounding_boxes.append(bounding_box)
                    detections.append(
                        {
                            "class": "floating_litter",
                            "predictedClass": "floating_litter",
                            "confidence": score,
                            "bbox": bounding_box,
                        }
                    )

            top_confidence = (
                max((detection["confidence"] for detection in detections), default=None)
            )
            ai_severity, advisory_area_status = estimate_advisory_assessment(
                detections,
                getattr(image, "width", 1),
                getattr(image, "height", 1),
            )
            self._send_json(
                200,
                {
                    "status": "available",
                    "prediction": "floating_litter" if detections else None,
                    "confidence": top_confidence,
                    "modelVersion": MODEL_VERSION,
                    "environment": environment,
                    "aiSeverity": ai_severity,
                    "advisoryAreaStatus": advisory_area_status if detections else "GOOD",
                    "verificationRecommendation": "HUMAN_REVIEW_REQUIRED",
                    "modelMetadata": {
                        "name": "YOLO11s",
                        "architecture": "YOLO11s",
                        "version": MODEL_VERSION,
                        "weightsPath": str(model_file),
                        "advisory": True,
                    },
                    "boundingBoxes": bounding_boxes,
                    "detections": detections,
                    "message": (
                        "Advisory detections returned. Human moderator review is required."
                        if detections
                        else "No floating litter detections met the confidence threshold."
                    ),
                },
            )
        except (HTTPError, URLError) as error:
            self._send_json(
                503,
                {
                    "status": "error",
                    "prediction": None,
                    "confidence": None,
                    "modelVersion": MODEL_VERSION,
                    "modelMetadata": None,
                    "boundingBoxes": [],
                    "detections": [],
                    "message": f"Unable to download the submitted image: {error}",
                },
            )
        except (OSError, ValueError) as error:
            self._send_json(
                503,
                {
                    "status": "error",
                    "prediction": None,
                    "confidence": None,
                    "modelVersion": MODEL_VERSION,
                    "modelMetadata": None,
                    "boundingBoxes": [],
                    "detections": [],
                    "message": f"Unable to process the submitted image: {error}",
                },
            )
        except Exception as error:
            self._send_json(
                503,
                {
                    "status": "error",
                    "prediction": None,
                    "confidence": None,
                    "modelVersion": MODEL_VERSION,
                    "modelMetadata": None,
                    "boundingBoxes": [],
                    "detections": [],
                    "message": f"Inference failed: {error}",
                },
            )

    def log_message(self, _format: str, *_args: Any) -> None:
        return


def main() -> None:
    if Path(MODEL_PATH).expanduser().is_file():
        load_model()
    server = ThreadingHTTPServer((HOST, PORT), AIRequestHandler)
    status = "model loaded" if model is not None else "model unavailable"
    print(f"BlueGuard AI service listening on port {PORT} ({status})")
    server.serve_forever()


if __name__ == "__main__":
    main()
