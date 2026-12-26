"""Pack the real project data behind the 3D stage into public/projects/holo.json.

Run by hand when a source changes (needs numpy, pillow, openpyxl, pydicom):

    python scripts/build-holo-data.py <folder>

<folder> holds copies of the public files, renamed:
    xray.dcm    RSNA-Pneumonia-Detection/selected_images/.../06327569-4e4f-4fdc-a116-db367c079669.dcm
    train.csv   Walmart-Store-Weekly-Sales-Forecasting/.../Data/train.csv
    churn.xlsx  ecommerce-customer-churn-prediction/.../dataset/E_Commerce_Dataset.xlsx
    books.csv   Book-webscrapper/Webscrapping_project/Data/books_data.csv

Nothing here is invented: every number in the output is read or summed from
those files. Customer IDs and the X-ray's metadata are not copied.
"""

import base64
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import openpyxl
import pydicom
from PIL import Image

src = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / "public" / "projects" / "holo.json"


def pack(values, dtype):
    return base64.b64encode(np.asarray(values, dtype=dtype).tobytes()).decode()


def xray(columns=108, rows=96):
    """Brightness of one sample radiograph. 0 = outside the body."""
    image = pydicom.dcmread(src / "xray.dcm").pixel_array.astype(np.float32)
    # Trim the scanner's black bars and the marker letters in the corner.
    image = image[104:912, 70:980]
    # Lift ribs out of the haze: remove the slow brightness changes, keep some of them.
    broad = np.asarray(Image.fromarray(image).resize((9, 8), Image.BOX).resize(image.shape[::-1], Image.BICUBIC))
    local = np.clip(0.5 + (image - broad) / 150, 0, 1)
    tone = 0.45 * (image / 255) + 0.55 * local
    small = np.asarray(Image.fromarray(tone.astype(np.float32)).resize((columns, rows), Image.BOX))
    raw = np.asarray(Image.fromarray(image).resize((columns, rows), Image.BOX))
    body = raw > 58
    body[:7, 94:] = False  # the "L" marker
    low, high = np.percentile(small[body], [2, 99])
    level = np.clip((small - low) / (high - low), 0, 1)
    return {"columns": columns, "rows": rows, "b64": pack(np.where(body, 1 + np.round(level * 254), 0).ravel(), "u1")}


def sales():
    """Weekly sales per store, summed over departments. Rows are stores, smallest first."""
    total = defaultdict(float)
    for row in csv.DictReader(open(src / "train.csv")):
        total[int(row["Store"]), row["Date"]] += float(row["Weekly_Sales"])
    dates = sorted({d for _, d in total})
    stores = sorted({s for s, _ in total}, key=lambda s: sum(total[s, d] for d in dates))
    peak = max(total.values())
    grid = [[round(total[s, d] / peak * 65535) for d in dates] for s in stores]
    return {
        "stores": stores,
        "firstWeek": dates[0],
        "weeks": len(dates),
        "heldOutFrom": next(i for i, d in enumerate(dates) if d >= "2012-05-25"),
        "peak": round(peak, 2),
        "b64": pack(grid, "<u2"),
    }


def customers():
    """One byte each: months with the company, +128 if the customer left. Unknown tenure is skipped."""
    book = openpyxl.load_workbook(src / "churn.xlsx", read_only=True)
    rows = book["E Comm"].iter_rows(values_only=True)
    head = next(rows)
    left, tenure = head.index("Churn"), head.index("Tenure")
    known = [r for r in rows if r[0] is not None and r[tenure] is not None]
    return {"b64": pack([int(r[tenure]) + 128 * int(r[left]) for r in known], "u1")}


def books():
    rows = list(csv.DictReader(open(src / "books.csv")))
    return {
        "pence": [round(float(r["price"]) * 100) for r in rows],
        "stars": "".join(r["rating"] for r in rows),
        "titles": [r["title"] for r in rows],
    }


data = {"xray": xray(), "sales": sales(), "customers": customers(), "books": books()}
out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
print(out, out.stat().st_size, "bytes")
