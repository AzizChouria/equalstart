# Course-first demo material

Source: Informatik 1, WS 2020/21, Prof. Helmut Seidl, TUM.
Six-page excerpt used for demo purposes. The original and derived PDFs are local
and excluded from Git; do not assume permission for public redistribution.

Create from the provided source, running from backend/:

```powershell
uv run python -m app.prepare_demo C:/Users/hamza/Downloads/folien-all.pdf ../demo/java_course_excerpt.pdf
```

The script refuses to overwrite existing files. Mapping:

| PDF page | Original slide | Topic |
|---|---|---|
| 1 | 20 | Variables |
| 2 | 22 | Assignment |
| 3 | 23 | Assignment notation and updates |
| 4 | 28 | Selection |
| 5 | 32 | Iteration example |
| 6 | 33 | While-loop execution |

Upload the excerpt, not the 1069-page original, using multipart field `pdf`.
Only an explicit `?use_cached=true` request loads a saved analysis of the exact
same byte-identical document. The response then says `analysis_source: cached`.
