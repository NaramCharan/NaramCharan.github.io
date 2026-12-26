# Project evidence

- `rsna-interface.png`: screenshot captured from the owner’s live RSNA application on 12 October 2026, at 1440 × 1000, after deploying the numeric-study-ID fix. Shows the actual stored `Case_1` radiograph before prediction; no inference result is fabricated. Live `Case_1` and `Case_42` image loads were verified.
- `walmart-model-comparison.png` and `walmart-feature-importance.png`: original result images from `NaramCharan/Walmart-Store-Weekly-Sales-Forecasting`, `walmart-recruiting-store-sales-forecasting/Output/`. LightGBM validation R² 0.955500, RMSE 4646.904168. The comparison/importance plots replace the former synthetic forecast curve; no real forecast-series export was published in that repository at review time.
- `churn-model-comparison.svg`: rendered from the held-out-test F1 values in `NaramCharan/ecommerce-customer-churn-prediction/README.md`: Random Forest 91.33%, XGBoost 94.74%, neural network 96.23%. Bars start at zero. This is a presentation of published metrics, not a live model evaluation.

- `walmart-validation.svg`: redrawn from the original comparison table above. Random Forest R² 0.936299; XGBoost 0.903282; LightGBM 0.955500. Bars start at zero. Original table and feature-importance plot remain available from the project details.
- `holo.json`: the data behind the 3D stage beside the project cards, packed by `scripts/build-holo-data.py` from files published in the owner’s own repositories. Nothing in it is simulated.
  - X-ray: one study from the RSNA Pneumonia Detection Challenge dataset that ships with the RSNA app as a sample, reduced to 108 × 96 brightness levels. The empty background and the side marker are left out, and no DICOM metadata is copied.
  - Sales: Walmart `train.csv`, summed per store and week (45 stores, 143 weeks). The last 23 weeks are the validation period.
  - Customers: tenure in months and whether the customer left, nothing else. 5,366 customers; those with no recorded tenure are left out.
  - Books: price, star rating and title of the 980 books in the scraper’s CSV export, in file order.
  - The Transformer’s shape is drawn from its configuration (4 blocks, 4 heads, 32-character context). It shows structure, not trained weights or output, and its caption says so.
- Transformer and book-scraper previews (in Project Details) are labelled architecture illustrations, based on their README/configuration. They do not claim execution output.
- `../stills/project-*.webp`: photographs of the 3D stage above, taken by `scripts/make-stills.mjs`, for phones. They show the same `holo.json` data. The other pictures in `../stills` are of the site's own 3D parts.
