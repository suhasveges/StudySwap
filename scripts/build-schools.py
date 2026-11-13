"""Build public/data/schools/XX.json: open public middle and high schools in every US state.

Where the data comes from: the Urban Institute Education Data API (free, no key).
It repackages the U.S. government's NCES school list (Common Core of Data).

How to run it (from the StudySwap folder, Mac or Windows):
    python3 scripts/build-schools.py        (Windows: py scripts/build-schools.py)
Re-run it about once a year to pick up new schools. Only uses Python's built-in modules.

What it does:
  1. For each state (+ DC), downloads schools at level 2 (middle), 3 (high) and 4 (other, like K-12).
  2. Keeps only open schools, and skips discipline/detention placements (DAEP, JJAEP, juvenile).
  3. Tidies names: "PLANO WEST SENIOR H S" -> "Plano West Senior High School".
  4. Names must be unique in the WHOLE country (the app treats the same name as the same school),
     so a name used in more than one place gets its city and state: "Memorial High School (Frisco, TX)".
  5. Writes one file per state, public/data/schools/TX.json = [names...] sorted A-Z.
     Sign-up asks for your state and loads only that file.
  Takes a few minutes (about 150 downloads).
"""
import json
import re
import urllib.request
from pathlib import Path

YEAR = 2022            # newest year the API had when this was written
# State number (FIPS code) -> postal code. 50 states + DC. js/signup.js has the same list.
STATES = {
    1: "AL", 2: "AK", 4: "AZ", 5: "AR", 6: "CA", 8: "CO", 9: "CT", 10: "DE", 11: "DC", 12: "FL",
    13: "GA", 15: "HI", 16: "ID", 17: "IL", 18: "IN", 19: "IA", 20: "KS", 21: "KY", 22: "LA", 23: "ME",
    24: "MD", 25: "MA", 26: "MI", 27: "MN", 28: "MS", 29: "MO", 30: "MT", 31: "NE", 32: "NV", 33: "NH",
    34: "NJ", 35: "NM", 36: "NY", 37: "NC", 38: "ND", 39: "OH", 40: "OK", 41: "OR", 42: "PA", 44: "RI",
    45: "SC", 46: "SD", 47: "TN", 48: "TX", 49: "UT", 50: "VT", 51: "VA", 53: "WA", 54: "WV", 55: "WI",
    56: "WY",
}
LEVELS = [2, 3, 4]     # 2 = middle, 3 = high, 4 = other (K-12, K-8...)
OPEN = {1, 3}          # school_status: 1 = open, 3 = new
SKIP_WORDS = {"DAEP", "JJAEP", "JUVENILE", "DETENTION", "HOMEBOUND"}

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "data" / "schools"

# Short forms the government list uses, and what they mean.
WORDS = {
    "INT": "Intermediate", "ACAD": "Academy", "SCH": "School", "CTR": "Center",
    "ALTER": "Alternative", "ALT": "Alternative", "JR": "Jr",
    "SR": "Senior", "MT": "Mount", "FT": "Fort", "PREP": "Prep",
    "JH": "Junior High", "HS": "High School",
}
# Kept in capitals
UPPER = {"KIPP", "IDEA", "STEM", "STEAM", "ISD", "CISD", "YES", "TAG", "IB", "CTE", "ECHS",
         "UT", "UTSA", "UNT", "PSJA", "NYOS", "AVID", "JROTC", "II", "III", "IV", "A&M", "P-TECH",
         "DSA", "TSU", "UTEP", "UTRGV", "KHS", "SPED", "CCTA"}
# Lowercase in the middle of a name
SMALL = {"OF", "AT", "AND", "THE", "FOR", "IN", "ON"}
# Short words with no vowels that are NOT acronyms ("Jr", "St"...)
NOT_ACRONYMS = {"JR", "SR", "ST", "DR", "MR", "MRS", "MS", "FT", "MT"}


def fetch(fips, level):
    """Download one state's schools at one level. The API pages its answers, so follow 'next'."""
    url = f"https://educationdata.urban.org/api/v1/schools/ccd/directory/{YEAR}/?fips={fips}&school_level={level}"
    rows = []
    while url:
        with urllib.request.urlopen(url, timeout=120) as res:
            data = json.load(res)
        rows += data["results"]
        url = data.get("next")
    return rows


def nice_word(word, first):
    """One word in title case: 'PLANO' -> 'Plano', 'MCKINNEY' -> 'McKinney', 'OF' -> 'of'."""
    if word in UPPER:
        return word
    if word.startswith("(") and len(word) > 1:   # "(EL PASO)" -> "(El Paso)"
        return "(" + nice_word(word[1:], True)
    if word.endswith(")") and len(word) > 1:
        return nice_word(word[:-1], True) + ")"
    if word.isalpha() and len(word) >= 2 and word not in NOT_ACRONYMS and not re.search(r"[AEIOUY]", word):
        return word   # no vowels = an acronym, like "SST"
    if word in SMALL and not first:
        return word.lower()
    if "-" in word:     # "HULL-DAISETTA" -> "Hull-Daisetta"
        return "-".join(nice_word(part, True) for part in word.split("-"))
    if "/" in word:     # "JUNIOR/SENIOR" -> "Junior/Senior"
        return "/".join(nice_word(part, True) for part in word.split("/"))
    if word == "ILTEXAS":
        return "ILTexas"
    if len(word) > 2 and word.startswith("MC"):
        return "Mc" + word[2:].capitalize()
    return word.capitalize()


def tidy(raw):
    """'PLANO WEST SENIOR H S' -> 'Plano West Senior High School'."""
    name = re.sub(r"\s+", " ", raw.strip().upper())
    # Two-letter short forms. Only after the first word, so initials at the start
    # ("J H HINES MIDDLE") stay initials.
    name = re.sub(r"(?<=\S) H S\b", " HIGH SCHOOL", name)
    name = re.sub(r"(?<=\S) J H\b", " JUNIOR HIGH", name)
    name = re.sub(r"\bJR/SR\b", "JUNIOR/SENIOR", name)
    name = re.sub(r"\bJH/HS\b", "JUNIOR HIGH/HIGH SCHOOL", name)
    name = re.sub(r"\bSP ED\b", "SPECIAL EDUCATION", name)
    name = re.sub(r"\bJR HIGH\b", "JUNIOR HIGH", name)
    name = re.sub(r"/H S\b", "/HIGH SCHOOL", name)
    name = re.sub(r"\bJH/", "JUNIOR HIGH/", name)
    name = re.sub(r"(?<=\S) EL$", " ELEMENTARY", name)   # only at the end: "EL PASO" stays El Paso
    words = " ".join(WORDS.get(w, w) for w in name.split(" ")).upper().split(" ")
    # "COPPELL MIDDLE" -> "Coppell Middle School" (only when MIDDLE is last)
    if words[-1] in {"MIDDLE", "INTERMEDIATE", "HIGH"}:
        words.append("SCHOOL")
    return " ".join(nice_word(w, i == 0) for i, w in enumerate(words))


def main():
    schools = set()   # (tidy name, city, state)
    for fips, state in STATES.items():
        count = 0
        for level in LEVELS:
            for r in fetch(fips, level):
                if r["school_status"] not in OPEN:
                    continue
                # Join spaced-out letters first, so "J J A E P" is caught as JJAEP
                joined = re.sub(r"\b([A-Z]) (?=[A-Z]\b)", r"\1", r["school_name"].upper())
                if SKIP_WORDS & set(re.split(r"[\s\-/()]+", joined)):
                    continue
                schools.add((tidy(r["school_name"]), nice_word_city(r["city_location"] or ""), state))
                count += 1
        print(f"{state}: {count} schools")

    # A name used in more than one place (anywhere in the US): add city + state.
    places = {}
    for name, city, state in schools:
        places.setdefault(name, set()).add((city, state))
    by_state = {state: set() for state in STATES.values()}
    for name, city, state in schools:
        unique = len(places[name]) == 1
        by_state[state].add(name if unique or not city else f"{name} ({city}, {state})")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    total = 0
    for state, names in by_state.items():
        path = OUT_DIR / f"{state}.json"
        path.write_text(json.dumps(sorted(names, key=str.lower), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        total += len(names)
    print(f"wrote {total} schools in {len(by_state)} files to {OUT_DIR}")


def nice_word_city(city):
    """'FORT WORTH' -> 'Fort Worth'."""
    return " ".join(nice_word(w, True) for w in city.upper().split())


if __name__ == "__main__":
    main()
