# OCR fixture format

Open [the benchmark](http://127.0.0.1:5173/benchmark.html) from the local development server. Select a single JSON manifest and any image files it references together in the file picker. The benchmark reads files in the browser and can download a private JSON report containing raw text, confidence, labels, mismatches, errors, and timing. Tesseract may download engine and language assets on first use.

## Version 1

```json
{
  "version": 1,
  "source": "private",
  "mode": "image",
  "cases": [
    {
      "id": "positive-example",
      "image": "tooltip-crop.png",
      "expected": "Scroll for Gloves for ATT 60%"
    },
    {
      "id": "negative-example",
      "image": "other-tooltip.png",
      "crop": { "x": 40, "y": 50, "w": 320, "h": 160 },
      "expected": null
    }
  ]
}
```

The filenames illustrate the format. This repository contains no gameplay screenshots.

- Use `source: "synthetic"` for generated inputs and `source: "private"` for locally collected screenshots. Use `mode: "image"` for images. A synthetic manifest can use `mode: "text"` with a `text` string per case to bypass OCR and exercise parsing and scoring. A manifest has one mode.
- IDs are unique and contain letters, digits, underscores, or hyphens, starting with a letter or digit. `expected` is the canonical name with exact spelling and capitalization, or JSON `null` for a non-scroll.
- `image` is a selected PNG, JPEG, or WebP filename with no directories. Omit `crop` if the image is already cropped. Otherwise specify integer source-pixel coordinates wholly inside the image. Image cases run the same cropped-image preprocessing as the scanner.
- For a self-contained fixture, supply `imageData` as a PNG data URL in place of `image` and `crop`. The scanner's **Download private fixture** action exports this format. To build a private dataset, combine the exported case objects in one manifest. Store exports in a local folder outside the repository or under the ignored `private-fixtures/` directory.

## Scoring

Exact-match accuracy divides exact label matches, including correct rejections, by successfully processed cases. A predicted name on a negative case is a false positive. A missing prediction on a positive case is a false negative. An incorrect name on a positive case counts as both. Image decoding and OCR failures are reported separately and excluded from the rates and latency aggregates. Check both the error count and the evaluated fraction before comparing runs.

Image latency is wall-clock milliseconds per case from local image decoding through candidate validation. The first case includes worker startup and may include asset downloads. The report includes individual durations, the mean, and nearest-rank p95. Compare runs on the same machine, browser, fixture order, and asset cache state.

Run [synthetic-text.json](synthetic-text.json) to smoke-test parsing and scoring. Its results cover authored strings only. Real-world accuracy requires labeled screenshots collected with permission.
