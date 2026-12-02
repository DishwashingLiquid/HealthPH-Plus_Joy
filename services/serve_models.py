"""Host the three existing model APIs in one CPU process, on loopback only.

Sharing PyTorch reduces overhead. Existing request/response schemas, checkpoints,
thresholds, and local service entry points remain owned by their service modules.
"""

import argparse
import asyncio
from contextlib import nullcontext
import json
import os
from pathlib import Path
import resource
import signal
import sys
from threading import Lock
import time


SERVICES = Path(__file__).resolve().parent


class SerializedPredictor:
    """Bound temporary inference memory and serialize CPU work across models."""

    def __init__(self, predictor, lock, batch_size):
        self.predictor = predictor
        self.lock = lock
        self.batch_size = batch_size

    def __getattr__(self, name):
        return getattr(self.predictor, name)

    def predict(self, text, **options):
        return self.predict_many([text], **options)[0]

    def predict_many(self, texts, **options):
        if not isinstance(texts, list) or not 1 <= len(texts) <= 32:
            raise ValueError("texts must be a list containing 1–32 texts")
        with self.lock:
            results = []
            for start in range(0, len(texts), self.batch_size):
                results.extend(self.predictor.predict_many(
                    texts[start:start + self.batch_size], **options,
                ))
            return results


def model_factories(batch_size):
    for service in ("language-detection-service", "disease-detection-service", "sentiment-analysis-service"):
        sys.path.insert(0, str(SERVICES / service))

    import torch
    from healthph_language.detector import LanguageDetector
    from healthph_plus.disease_inference import DiseasePredictor
    from healthph_sentiment.inference import SentimentPredictor

    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    lock = Lock()

    def wrapped(factory):
        return lambda: SerializedPredictor(factory(), lock, batch_size)

    return {
        "language": wrapped(LanguageDetector),
        "disease": wrapped(DiseasePredictor),
        "sentiment": wrapped(SentimentPredictor),
    }


def memory_snapshot(stage, started):
    peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    if sys.platform != "darwin":
        peak *= 1024
    result = {
        "stage": stage, "platform": sys.platform,
        "peak_process_mib": round(peak / 2**20, 1),
        "elapsed_seconds": round(time.monotonic() - started, 2),
    }
    for name, filename in (("container_mib", "memory.current"), ("container_peak_mib", "memory.peak")):
        path = Path("/sys/fs/cgroup") / filename
        try:
            if path.is_file():
                result[name] = round(int(path.read_text()) / 2**20, 1)
        except (OSError, ValueError):
            pass
    return result


def profile(factories):
    """Synthetic inference only; run in isolation, not beside a running worker."""
    started = time.monotonic()
    predictors = {}
    for name, factory in factories.items():
        predictors[name] = factory()
        predictors[name].predict("May ubo at lagnat ako at nag-aalala ako.")
        print(json.dumps(memory_snapshot(f"{name}_ready", started)), flush=True)
    for count in (1, 4, 32):
        texts = ["May ubo at lagnat ako at nag-aalala ako."] * count
        for predictor in predictors.values():
            if len(predictor.predict_many(texts)) != count:
                raise RuntimeError("Incorrect prediction count")
        print(json.dumps(memory_snapshot(f"batch_{count}", started)), flush=True)
    long_texts = [("May ubo at lagnat ako at nag-aalala ako. " * 300)[:10000]] * 4
    for predictor in predictors.values():
        predictor.predict_many(long_texts)
    print(json.dumps(memory_snapshot("long_inputs", started)), flush=True)


async def serve(factories, ports):
    import uvicorn
    from healthph_language.api import create_app as language_app
    from healthph_plus.disease_api import create_app as disease_app
    from healthph_sentiment.api import create_app as sentiment_app

    apps = (
        language_app(detector_factory=factories["language"]),
        disease_app(predictor_factory=factories["disease"]),
        sentiment_app(predictor_factory=factories["sentiment"]),
    )
    servers = [uvicorn.Server(uvicorn.Config(
        app, host="127.0.0.1", port=port, workers=1, loop="asyncio",
        limit_concurrency=8, backlog=16, timeout_graceful_shutdown=20,
    )) for app, port in zip(apps, ports)]
    # One coordinator owns signals; individual Uvicorn listeners must not replace it.
    for server in servers:
        server.capture_signals = nullcontext

    stopping = False

    def stop():
        nonlocal stopping
        stopping = True
        for server in servers:
            server.should_exit = True

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, stop)
    tasks = [asyncio.create_task(server.serve()) for server in servers]
    try:
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        if not stopping:
            for task in done:
                task.result()
            raise RuntimeError("A model listener stopped; restarting the shared worker")
    finally:
        stop()
        try:
            await asyncio.wait_for(asyncio.gather(*tasks, return_exceptions=True), 30)
        except asyncio.TimeoutError:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
        for sig in (signal.SIGINT, signal.SIGTERM):
            loop.remove_signal_handler(sig)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", action="store_true")
    parser.add_argument("--ports", nargs=3, type=int, default=(8001, 8002, 8003))
    args = parser.parse_args()
    if len(set(args.ports)) != 3 or any(not 1 <= port <= 65535 for port in args.ports):
        parser.error("Use three distinct valid ports")
    batch_size = int(os.getenv("HEALTHPH_MODEL_MICROBATCH_SIZE", "4"))
    if not 1 <= batch_size <= 32:
        parser.error("HEALTHPH_MODEL_MICROBATCH_SIZE must be between 1 and 32")
    for name in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
        os.environ[name] = "1"
    os.environ["TOKENIZERS_PARALLELISM"] = "false"
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    factories = model_factories(batch_size)
    if args.profile:
        profile(factories)
    else:
        asyncio.run(serve(factories, args.ports))


if __name__ == "__main__":
    main()
