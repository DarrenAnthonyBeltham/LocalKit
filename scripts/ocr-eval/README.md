# Offline OCR Evaluation & ONNX Export Harness

Standalone offline tooling for benchmarking OCR outputs against receipt fixtures and validating ONNX model/cache readiness.
Not imported by any runtime application code.

## Usage

```bash
python scripts/ocr-eval/eval_receipts.py --fixtures src/tools/split-bills/receiptParser.fixtures.json
```
