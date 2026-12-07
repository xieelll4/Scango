"""
Builds the DOH medicine list from the official PDF.

Source: Department of Health, Philippine National Formulary (PNF),
Essential Medicines List, Volume I, 8th Edition. A copy updated to
02 Nov 2022 is published by PhilHealth:
  https://www.philhealth.gov.ph/partners/providers/pdf/PNF-EML_11022022.pdf
Newer editions: https://pnf.doh.gov.ph (download the PDF in your browser).

Usage (run again whenever DOH publishes a new edition):
    pip install pdfplumber
    python scripts/import-pnf.py path/to/PNF-EML.pdf

Writes src/data/phMedicines/doh-pnf.json, used by the app's reader (to
recognise medicine names) and by the server's drug-name checking.

How the PDF is read: each drug page has two columns. "Active Ingredient"
names are on the left; "Route of Administration / Pharmaceutical Forms and
Strengths" (e.g. "Oral: 500 mg tablet") on the right. Only the names are
kept; each left-column line is one medicine unless it clearly continues the
line above (see main()).
"""
import json
import re
import sys
from datetime import date
from pathlib import Path

import pdfplumber

OUT = Path(__file__).resolve().parent.parent / "src" / "data" / "phMedicines" / "doh-pnf.json"
SOURCE_URL = "https://www.philhealth.gov.ph/partners/providers/pdf/PNF-EML_11022022.pdf"


def lines_of(page):
    """Groups a page's words into lines: (top, left_text, right_text)."""
    words = page.extract_words()
    header = next((w for w in words if w["text"] == "Route"), None)
    if header is None:
        return None  # not a drug-list page
    split = header["x0"] - 8  # the right column starts just left of "Route"
    rows = {}
    for w in words:
        if w["top"] <= header["top"] + 16:  # skip the column headers
            continue
        rows.setdefault(round(w["top"] / 3), []).append(w)
    out = []
    for key in sorted(rows):
        row = sorted(rows[key], key=lambda w: w["x0"])
        left = " ".join(w["text"] for w in row if w["x1"] <= split + 4)
        right = " ".join(w["text"] for w in row if w["x1"] > split + 4)
        out.append((row[0]["top"], left.strip(), right.strip()))
    return out


# "(1, 2)", "(1,", "(1", "(B)", "(Inj. -": markers, not part of a medicine name.
FOOTNOTE = re.compile(r"\(\s*(?:\d[\d,\s]*\)?|[A-Z]\)|Inj\.[^)]*)\s*$|\(\s*\d[\d,\s]*\)")


def unbalanced(text):
    return text.count("(") > text.count(")")


def clean(raw):
    """'Atropine (as sulfate) (1, 2)' -> name 'Atropine';
    'Ascorbic Acid (vitamin C)' -> name 'Ascorbic Acid', alias 'vitamin C'."""
    text = re.sub(r"\s+", " ", raw.replace("‐", "-").replace("●", " ")).strip().rstrip(",")
    aliases, salts = [], []
    # Herbal medicines: "Lagundi [Vitex negundo L.]" -> alias "Vitex negundo L."
    # Keep only the two-word Latin name, without the botanist or plant family.
    for latin in re.findall(r"\[([^\]]*)\]", text):
        aliases.append(" ".join(latin.split()[:2]))
    text = re.sub(r"\[[^\]]*\]", "", text)
    text = re.sub(r"\([^)]*$", "", text)  # a bracket that never closes
    text = re.sub(r"\s+(Multi-dose|following minimum)\b.*$", "", text)  # description, not name
    for inner in re.findall(r"\(([^()]*)\)", text):
        inner_s = inner.strip()
        if re.fullmatch(r"[\d,\s]+|[A-Z]{1,2}", inner_s):
            continue  # footnote markers such as (1, 2) or (B)
        if inner_s.lower().startswith("as "):
            salts.append(inner_s[3:])
        else:
            aliases.append(inner_s)
    name = re.sub(r"\([^()]*\)", "", text)
    name = re.sub(r"\s+", " ", name).strip(" ,*")
    return name, aliases, salts


def main(pdf_path):
    entries = []
    current = None
    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            lines = lines_of(page)
            if lines is None:
                continue
            for _top, left, _right in lines:
                if not left or left.startswith("*") or re.fullmatch(r"[\d\W]+", left):
                    continue  # page numbers, "*Reserve Antimicrobial" notes
                # Footnote markers such as "(1, 2)", "(B)" or a "(1," cut off at
                # the line end are not part of the name; remove them first so an
                # open bracket does not glue the next medicines onto this one.
                left = FOOTNOTE.sub("", left).strip()
                if not left:
                    continue
                prev = current["raw"].rstrip() if current else ""
                # A line continues the name above only when it clearly has to:
                # the name above ends in "+", ",", "and", "in", "w/", "-", has an
                # open bracket, or this line starts in lowercase or with a bracket.
                continuing = current is not None and current["lines"] < 3 and (
                    unbalanced(prev)
                    or re.search(r"(\+|,|-|/|\band|\bwith|\bin|\bw/)$", prev)
                    or left[0].islower()
                    or left[0] in "(+"
                    or re.match(r"^(Solution|Vaccine|Toxoids?|Type|Combined|Recombinant|Chloride)\b", left)
                )
                if continuing:
                    current["raw"] += " " + left
                    current["lines"] += 1
                else:
                    current = {"raw": left, "lines": 1}
                    entries.append(current)

    # Strengths are NOT kept: on many pages the names are stacked and the
    # strengths column does not line up with them, so a strength could end up
    # under the wrong medicine. Names are all the reader needs.
    medicines, seen = [], set()
    for entry in entries:
        name, aliases, salts = clean(entry["raw"])
        if len(name) < 3 or not re.search(r"[A-Za-z]{3}", name) or name[0].islower():
            continue
        if name in ("Acid", "Cell", "Standard", "Solution", "Vaccine"):
            continue  # pieces of a longer name split across lines
        key = name.lower()
        if key in seen:
            continue
        seen.add(key)
        medicines.append({"name": name, "aliases": aliases, "salts": salts})

    OUT.parent.mkdir(parents=True, exist_ok=True)
    data = {
        "source": "Department of Health (Philippines) - Philippine National Formulary, Essential Medicines List, Vol. I, 8th Ed. (as of 02 Nov 2022)",
        "sourceUrl": SOURCE_URL,
        "importedAt": date.today().isoformat(),
        "note": "Names for recognising medicines only. Not dosing advice. Check the current edition at pnf.doh.gov.ph.",
        "count": len(medicines),
        "medicines": medicines,
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Wrote {len(medicines)} medicines to {OUT}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(1)
    main(sys.argv[1])
