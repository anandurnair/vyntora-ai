"""Download the quantized Xenova MiniLM export and verify the exact assets."""
import hashlib
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).parent / ".models"
URL = "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/"
FILES = {
    "onnx/model_quantized.onnx": ("model.onnx", "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1"),
    "tokenizer.json": ("tokenizer.json", "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0"),
}

if __name__ == "__main__":
    ROOT.mkdir(exist_ok=True)
    for remote, (name, digest) in FILES.items():
        path = ROOT / name
        if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() == digest:
            continue
        with urlopen(URL + remote, timeout=120) as response:
            data = response.read(30000000)
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f"Checksum mismatch for {name}")
        path.write_bytes(data)
    print("MiniLM ready")
