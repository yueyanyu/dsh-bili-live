#!/usr/bin/env python3
"""BGE 句向量常驻 worker。

只做一件事：加载本地 transformers 模型，提供 /embed HTTP 接口。
由 bili-live 插件按需启动；模型目录、端口文件和 token 都从命令行传入。
"""
import json
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import torch
from transformers import AutoModel, AutoTokenizer

MODEL_DIR = sys.argv[1]
PORT_FILE = sys.argv[2]
TOKEN = sys.argv[3]
DEVICE = sys.argv[4] if len(sys.argv) > 4 else "cpu"

_lock = threading.Lock()
_tokenizer = None
_model = None
_device = torch.device(DEVICE if DEVICE in ("cpu", "cuda") else ("cuda" if torch.cuda.is_available() else "cpu"))


def load_model():
    global _tokenizer, _model
    if _model is not None:
        return
    _tokenizer = AutoTokenizer.from_pretrained(MODEL_DIR, local_files_only=True)
    _model = AutoModel.from_pretrained(MODEL_DIR, local_files_only=True)
    _model.to(_device)
    _model.eval()


def embed(texts):
    load_model()
    inputs = _tokenizer(
        texts,
        padding=True,
        truncation=True,
        max_length=512,
        return_tensors="pt",
    )
    inputs = {k: v.to(_device) for k, v in inputs.items()}
    with torch.inference_mode():
        out = _model(**inputs).last_hidden_state[:, 0]
        out = torch.nn.functional.normalize(out, p=2, dim=1)
    return out.detach().cpu().tolist()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            return self._json(200, {"ok": True, "loaded": _model is not None, "device": str(_device)})
        return self._json(404, {"ok": False, "error": "not found"})

    def do_POST(self):
        if self.path != "/embed":
            return self._json(404, {"ok": False, "error": "not found"})
        if TOKEN and self.headers.get("x-embed-token") != TOKEN:
            return self._json(403, {"ok": False, "error": "forbidden"})
        try:
            length = int(self.headers.get("content-length") or 0)
            raw = self.rfile.read(length)
            data = json.loads(raw.decode("utf-8"))
            texts = data.get("texts") or []
            if not isinstance(texts, list):
                raise ValueError("texts must be a list")
            texts = [str(x) for x in texts][:64]
            if not texts:
                return self._json(200, {"ok": True, "vectors": []})
            with _lock:
                vectors = embed(texts)
            return self._json(200, {"ok": True, "vectors": vectors})
        except Exception as exc:  # 返回给 Node，便于日志和降级
            return self._json(500, {"ok": False, "error": str(exc)})


def main():
    # 先加载，避免第一次转写时再吃模型加载延迟；失败直接退出让 Node 回退哈希。
    load_model()
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    port = server.server_address[1]
    tmp = f"{PORT_FILE}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"port": port, "pid": os.getpid()}, f)
    os.replace(tmp, PORT_FILE)
    server.serve_forever()


if __name__ == "__main__":
    main()
