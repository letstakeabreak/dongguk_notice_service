# Official D-flex text PDF fixtures

Captured from public Dongguk University weekly menu posts on 2026-10-27.

| Fixture | Post | Published menu period | Bytes | SHA-256 |
| --- | --- | --- | --- | --- |
| `dflex.pdf` | <https://www.dongguk.edu/article/FOODDFLEX/detail/26766712> | 2026-10-26–2026-10-30 | 134291 | `bb5881d1c2a5b1d284591e59196df3153386e785bd1f8449f5292ef4f23e5b65` |
| `dflex-previous.pdf` | <https://www.dongguk.edu/article/FOODDFLEX/detail/26766627> | 2026-10-19–2026-10-23 | 137478 | `818b966f60a3bab0f3fc11b2789c1bd552931f83d0c256e5409b47dc8fd44f3d` |

The corresponding `*-runs.json` contains nonempty PDF text items as `{text,x,y,width}` from PDFJS `getTextContent()`. Coordinates use the PDF's bottom-left origin. They are reduced structural fixtures for failure injection; the PDF integration tests run extraction against the actual files separately.

Menu expectations in `meal-text.test.mjs` were compared with the published PDF text and rendered research material. These fixtures demonstrate the two observed weeks, not that all future layouts are supported. Allergy and origin footnotes are not converted into per-dish claims.
