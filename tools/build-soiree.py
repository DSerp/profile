"""Records what Soiree's two models say about a sample wedding, for the two demos in the Soiree section.

    pip install pillow
    GEMINI_API_KEY=... python tools/build-soiree.py

Writes public/soiree/answers.json and the photos beside it. The page only reads those files, so no key and no model
call ever reaches a visitor. Everything the models are sent matches Soiree: a preview made with Pillow at 1280 pixels,
gemini-embedding-2 at 768 dimensions, and gemini-decision-2 with the questions in GeminiPhotoAssessor (set v1). When
Soiree changes one of those, change it here and run this again. A run makes about 140 calls and costs about a cent.
Python rather than Node, like the other tools, because Soiree makes its previews with Pillow.

It also scores every photo at 33 embedding sizes, from 128 numbers to all 3,072. Asking Gemini for fewer numbers gives the
first ones of the 3,072, rescaled to length 1 (the same to 6 decimals), so one call for each photo and search covers them all.
"""
import base64
import datetime
import io
import json
import math
import os
import pathlib
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageFilter

OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "soiree"
API = "https://generativelanguage.googleapis.com/v1beta/"
EMBEDDER, DIMENSIONS = "gemini-embedding-2", 768  # the size Soiree asks for
# The sizes to score at, evenly spread on a logarithmic scale, with Soiree's own among them
SIZES = [round(128 * 6 ** (i / 18)) for i in range(18)] + [round(768 * 4 ** (i / 14)) for i in range(15)]
MIN_SIMILARITY, BELOW_BEST = 0.34, 0.06  # Soiree's gallery-search.min-similarity and gallery-search.below-best
ASSESSOR, RESOLUTION = "gemini-decision-2", "medium"
PREVIEW, SMALL, LARGE = 1280, 560, 1280  # longest side, in pixels: what the models see, and the page's two sizes

# Fotógrafo Samuel Cruz's pier wedding on Unsplash, the one on Soiree's home page: name, Unsplash's id, description
PHOTOS = [
    ("ceremony-setup", "1768777272686-f4397ef7ab47", "Two chairs and a wooden table set for the ceremony, by the water"),
    ("ceremony", "1768777272290-010683770e66", "Guests seated under white canopies on the pier"),
    ("pier", "1768777272556-908f49c0999e", "The pier and its guests, seen from across the water"),
    ("bride-and-dad", "1768777271115-9c890ac233ac", "The bride arriving with her parents on the pier"),
    ("bridesmaid-bouquet", "1768777272985-ee82cb2b7b63", "A bridesmaid in pale green holding white flowers"),
    ("flower-girl-boats", "1768777271036-5dee8d047bb4", "The flower girl in a pink dress, looking at the boats"),
    ("flower-girl-pillow", "1768777270962-eeadf48210ba", "The flower girl holding the ring pillow by the water"),
    ("flower-girl-veranda", "1768611873196-a30c92493c7e", "The flower girl waiting beside the flowers"),
    ("ring-pillow", "1768777272774-f0c8eee98d03", "The flower girl from behind, with a bow in her hair"),
    ("pier-photo", "1768611873428-3ce6e5d7eade", "The groom taking a photo with his phone on the pier"),
    ("phone-recording", "1768777271060-4b76e9ebf582", "A phone on a tripod recording the ceremony"),
    ("sand-ceremony", "1768611873303-107aea9f4afb", "The couple pouring sand into a glass bottle"),
    ("unity-candles", "1768611873832-ef72b7c0429a", "Several hands lighting a candle together"),
    ("sunset-kiss", "1768777272833-358b38cc41cc", "The couple kissing by the water after sunset"),
    ("mom-hug", "1768777274288-dfe16d5dae1c", "The bride and her mother arm in arm, from behind"),
    ("mom-walk", "1768777273649-0798502b6c8c", "The bride and her mother walking hand in hand"),
    ("flower-girl", "1768777272362-f718fd533c8d", "The flower girl watching the bride dance"),
    ("sparklers-wide", "1768777273847-e5d8531b7fc5", "The first dance, in a ring of guests with sparklers"),
    ("sparkler-dance", "1768777272462-20dc1e62bb9b", "The couple dancing close, sparklers behind them"),
    ("kiss-sparklers", "1769230375941-55a7f556d7f1", "The couple kissing among sparklers"),
    ("sparklers-bw", "1768611873658-5f041a413341", "Guests holding sparklers, in black and white"),
    ("last-dance-bw", "1768777274270-5598fb227aa7", "The couple dancing, in black and white"),
    ("embrace-bw", "1768777272536-da771279c819", "The bride and groom laughing cheek to cheek, in black and white"),
    ("bouquet", "1768777272663-b2ffa364043c", "The bride holding up her bouquet as she dances"),
    ("bouquet-night", "1768777272585-62187454c46f", "The bride raising her bouquet by the water at night"),
    ("walk-water-bw", "1768777272484-efb9aa7c1abf", "The couple walking by the water at night, in black and white"),
    ("kiss-dock-bouquet", "1768777273903-30c10f18c7ef", "The couple kissing on the dock at night"),
    ("bride-night", "1769038933447-d4482066aadb", "The bride alone on the pier at night"),
]

# Things a guest might look for, one that isn't in this gallery, and keyboard mash, which should find nothing. The demo opens
# on the first, which the page's text describes.
QUERIES = ["mom and the bride", "sparklers", "first dance", "flower girl", "by the water at night", "someone taking a photo",
           "holding hands around a candle", "black and white", "empty chairs", "birthday cake", "asljkdhasljkdhkljashd"]

# The shots a visitor can spoil, and by how much: blur is a Gaussian's radius as a share of the photo's longest side
SPOIL = ["kiss-sparklers", "unity-candles", "bridesmaid-bouquet"]
BLUR, LIGHT = [0, 0.002, 0.005, 0.012, 0.03], [1, 0.45, 0.2, 0.08, 0.02]

QUESTIONS = {
    "explicit": {"type": "noul", "instructions": "Is this photo sexually explicit?", "criteria": {
        "false_description": "Everything else, which is the norm at a wedding or party: cleavage, low-cut or sheer clothing, swimwear, "
                             "underwear or lingerie, shirtless people, kissing, close or suggestive dancing, drinking, "
                             "artistic, implied or partly covered nudity, breastfeeding, and babies or children being bathed "
                             "or changed.",
        "true_description": "The photo plainly shows exposed genitals, or people engaged in a sexual act."}},
    "junk": {"type": "noul", "instructions": "Was this photo taken by accident?", "criteria": {
        "false_description": "A photo someone meant to take, even if it is dark, blurry or badly framed.",
        "true_description": "An accidental shot with nothing meant in it: taken in a pocket or bag, of the floor or ceiling by "
                            "mistake, an almost black or blank frame, a finger covering most of the lens, or a smear of "
                            "motion with no subject."}},
    "sharpness": {"type": "score", "instructions": "How sharp and in focus is the photo's main subject?", "criteria": [
        "So blurred or out of focus that nothing can be made out.",
        "Heavily blurred: the subject can be guessed but not seen clearly.",
        "Noticeably soft or shaken, but the subject is recognizable.",
        "Mostly sharp, with slight softness or motion blur.",
        "Crisp: the subject is in sharp focus."]},
    "lighting": {"type": "score", "instructions": "How good is the lighting of this photo?", "criteria": [
        "Unusable: almost black, or blown out to white.",
        "Poor: very dark, harsh or washed out, details lost.",
        "Fair: dim, uneven or grainy, but the subject shows.",
        "Good: the subject is clearly lit, with minor flaws.",
        "Excellent: flattering, even light, or deliberate mood lighting that works."]},
    "moment": {"type": "score", "instructions": "As a keepsake of the event, how good a moment does this photo capture?", "criteria": [
        "Nothing worth keeping: no subject, or an unintended view.",
        "Little interest: an empty room, a back of a head, people caught mid-blink or looking away.",
        "An ordinary snapshot of the event, people or decor.",
        "A good moment: people engaged, smiling or interacting, or a well-composed detail.",
        "A highlight: genuine emotion, laughter, a key moment of the event, or a striking composition."]},
}


def post(path, body):
    request = urllib.request.Request(API + path, json.dumps(body).encode(), {
        "content-type": "application/json", "x-goog-api-key": os.environ.get("GEMINI_API_KEY", "")})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(request, timeout=60) as answer:
                return json.load(answer)
        except urllib.error.HTTPError as e:
            if attempt == 5 or e.code not in (429, 500, 502, 503, 504):
                raise SystemExit(f"{path}: HTTP {e.code} {e.read().decode(errors='replace')[:600]}")
            time.sleep(2 ** attempt)


def jpeg(image):
    out = io.BytesIO()
    image.save(out, "JPEG", optimize=True, quality=60)  # as functions/image-compress does
    return base64.b64encode(out.getvalue()).decode()


def embed(part):
    values = post(f"models/{EMBEDDER}:embedContent", {"model": f"models/{EMBEDDER}", "content": {"parts": [part]},
                                                      "output_dimensionality": SIZES[-1]})["embedding"]["values"]
    assert len(values) == SIZES[-1]
    return values


def embed_image(image):
    return embed({"inline_data": {"mime_type": "image/jpeg", "data": jpeg(image)}})


def embed_text(text):
    return embed({"text": text})


def assess(image):
    """One photo's answers: two probabilities, and for each rubric the chance of every level, 0 to 4."""
    reply = post("decisions", {"model": ASSESSOR, "questions": QUESTIONS, "input": [
        {"type": "image", "data": jpeg(image), "mime_type": "image/jpeg", "resolution": RESOLUTION}]})
    if "answers" not in reply:
        raise SystemExit(f"no answers: {json.dumps(reply)[:600]}")
    said = reply["answers"]
    return {name: round(said[name]["noul"], 4) if q["type"] == "noul" else
            {"score": round(said[name]["score"], 3), "levels": [round(said[name]["probabilities"][str(i)], 3) for i in range(5)]}
            for name, q in QUESTIONS.items()}


def score(a, b, size):
    """Cosine similarity of the first numbers of two vectors: what Soiree would work out if it asked for that many."""
    a, b = a[:size], b[:size]
    return round(sum(x * y for x, y in zip(a, b)) / math.sqrt(sum(x * x for x in a) * sum(y * y for y in b)), 4)


def spoil(image, blur, light):
    # the page does the same with CSS: blur() takes the same radius, and brightness() multiplies the same way
    if blur:
        image = image.filter(ImageFilter.GaussianBlur(blur * max(image.size)))
    return image.point([round(v * light) for v in range(256)] * 3) if light < 1 else image


def preview(unsplash):
    url = f"https://images.unsplash.com/photo-{unsplash}?w={PREVIEW}&h={PREVIEW}&fit=max&q=90&fm=jpg"
    with urllib.request.urlopen(url, timeout=60) as answer:
        image = Image.open(io.BytesIO(answer.read())).convert("RGB")
    image.thumbnail((PREVIEW, PREVIEW))
    return image


def save(image, name, side):
    small = image.copy()
    small.thumbnail((side, side), Image.LANCZOS)
    small.save(OUT / name, "WEBP", quality=74, method=6)
    return small.size


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(6) as pool:
        previews = dict(zip([p[0] for p in PHOTOS], pool.map(lambda p: preview(p[1]), PHOTOS)))
        vectors = list(pool.map(embed_image, previews.values()))
        searches = list(pool.map(embed_text, QUERIES))
        answers = list(pool.map(assess, previews.values()))
        steps = [(name, b, l) for name in SPOIL for b in range(len(BLUR)) for l in range(len(LIGHT))]
        spoiled = list(pool.map(lambda s: assess(spoil(previews[s[0]], BLUR[s[1]], LIGHT[s[2]])), steps))

    photos = []
    for (name, _, alt), said in zip(PHOTOS, answers):
        width, height = save(previews[name], f"{name}.webp", SMALL)
        photos.append({"name": name, "alt": alt, "width": width, "height": height, "answers": said})
    for name in SPOIL:
        save(previews[name], f"{name}-large.webp", LARGE)
    each = len(LIGHT)
    grids = {name: [spoiled[i * len(BLUR) * each + b * each:][:each] for b in range(len(BLUR))] for i, name in enumerate(SPOIL)}
    (OUT / "answers.json").write_text(json.dumps({
        "recorded": datetime.date.today().isoformat(),
        "photos": photos,
        "search": {"model": EMBEDDER, "minSimilarity": MIN_SIMILARITY, "belowBest": BELOW_BEST,
                   "sizes": SIZES, "size": DIMENSIONS, "queries": [
                       {"text": q, "scores": [[score(v, s, size) for v in vectors] for size in SIZES]} for q, s in zip(QUERIES, searches)]},
        "scoring": {"model": ASSESSOR, "blur": BLUR, "light": LIGHT, "spoiled": grids,
                    "rubrics": {k: q["criteria"] for k, q in QUESTIONS.items() if q["type"] == "score"}},
    }, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(photos)} photos, {sum(f.stat().st_size for f in OUT.iterdir()) // 1024} KB in {OUT}")


if __name__ == "__main__":
    main()
