"""Create the agreed six-slide excerpt without modifying the original course PDF."""
import argparse
from pathlib import Path

import pymupdf


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.source.resolve() == args.output.resolve() or args.output.exists():
        parser.error("Choose a new output path; source and existing files are never overwritten.")
    with pymupdf.open(args.source) as original, pymupdf.open() as excerpt:
        for page in (20, 22, 23, 28, 32, 33):
            excerpt.insert_pdf(original, from_page=page - 1, to_page=page - 1)
        excerpt.set_metadata({"title": "Informatik 1 — six-slide demo excerpt",
            "author": "Helmut Seidl, TUM", "subject": "WS 2020/21; original slides 20,22,23,28,32,33"})
        args.output.parent.mkdir(parents=True, exist_ok=True)
        excerpt.save(args.output)
    print(f"Created six-slide excerpt: {args.output}")


if __name__ == "__main__":
    main()
