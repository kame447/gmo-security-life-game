"""Validate recorded image hashes and build the final human-review gallery.

Run from any directory after PNG evidence has been restored from the private Site.
This combines completed reviews; it does not perform or replace visual inspection.
"""

from collections import Counter
from hashlib import sha256
from html import escape
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[2]
FINAL = "2926097dbeb337fbde0a93088da21a1f664c3617"


def read(path):
    return json.loads((ROOT / path).read_text())


def check_image(path, expected):
    actual = sha256((ROOT / path).read_bytes()).hexdigest()
    assert actual == expected, f"image changed: {path}"


def write_json(path, value):
    (ROOT / path).write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")


def main():
    manifest = read("people/all-frames/manifest.json")
    compatibility = read("people/role-fixes/compatibility.json")
    fixes = read("people/role-fixes/manifest.json")
    fixed_reviews = read("people/role-fixes/review.json")
    independent = read("people/role-fixes/review-prop-depth.json")
    human_hash = sha256((REPO / "game/src/render/people/human.ts").read_bytes()).hexdigest()
    assert human_hash == manifest["humanSourceSha256"] == compatibility["humanSourceSha256"]
    assert sha256((REPO / "game/src/render/people/profiles.ts").read_bytes()).hexdigest() == compatibility["profilesSourceSha256"]
    assert fixed_reviews["status"] == "completed" and independent["allPassed"]
    assert fixed_reviews["reviewedFrames"] == independent["framesInspected"] == 800
    assert compatibility["changedPriorIndices"] == [272, 273, 274, 275, 278]
    assert compatibility["unchangedAppearances"] == 275
    assert len(compatibility["checks"]) == 280
    assert all(c["unchanged"] == c["representativeFullProfileUnchanged"] for c in compatibility["checks"])

    reviewed = []
    review_paths = ["review-000-093.json", "review-094-186.json", "review-187-279.json"]
    for name in review_paths:
        review = read("people/all-frames/" + name)
        assert review.get("status") == "completed" or review.get("complete") or review.get("allFramesVisuallyInspected")
        records = review.get("profiles", review.get("reviews"))
        for record in records:
            old = manifest["profiles"][record["index"]]
            assert record["sha256"] == old["sha256"]
            assert record.get("frames", record.get("framesReviewed", record.get("framesInspected"))) == 160
            check_image("people/all-frames/" + record["file"], record["sha256"])
            reviewed.append(record["index"])
    assert Counter(reviewed) == Counter(range(280)), "missing or duplicate NPC review"

    replacements = {p["priorIndex"]: p for p in fixes["profiles"]}
    assert set(replacements) == set(compatibility["changedPriorIndices"])
    for review in [fixed_reviews, independent]:
        for record in review["profiles"]:
            check_image("people/role-fixes/" + record["file"], record["sha256"])
            assert replacements[record["priorIndex"]]["sha256"] == record["sha256"]

    entries = []
    for old in manifest["profiles"]:
        fixed = replacements.get(old["index"])
        item = fixed or old
        folder = "role-fixes" if fixed else "all-frames"
        entries.append({
            "index": old["index"], "identity": item["profile"]["identity"],
            "profile": item["profile"], "stages": item["stages"],
            "file": folder + "/" + item["file"], "sha256": item["sha256"],
            "frames": 160, "reviewSource": "91e3573" if fixed else "3732366",
        })
    player = read("people/player-ages/review.json")
    assert player["status"] == "completed" and player["reviewedFrames"] == 2560
    assert player["humanSourceSha256"] == human_hash
    for item in player["profiles"]:
        check_image("people/player-ages/" + item["file"], item["sha256"])
    dog = read("people/player-ages/dog-capture.json")
    assert dog["visualReview"]["status"] == "completed" and not dog["pageErrors"]
    for item in dog["images"]:
        check_image("people/player-ages/" + item["file"], item["sha256"])
    rooms = read("rooms/review.json")
    assert rooms["status"] == "completed" and rooms["count"] == len(rooms["rooms"]) == 70
    for item in rooms["rooms"]:
        check_image("rooms/" + item["file"], item["sha256"])

    certificate = {
        "sourceCommit": FINAL,
        "status": "completed-for-enumerated-standard-poses",
        "humanSourceSha256": human_hash,
        "runtimeSourceEvidence": "source-provenance.json",
        "method": "Combined completed individual visual reviews after checking each recorded image SHA-256, complete index coverage, and source/profile equivalence. This script does not itself inspect appearance.",
        "npc": {"appearances": 280, "identities": len({e["identity"] for e in entries}),
                "framesPerAppearance": 160, "frames": 44800,
                "retainedUnchangedAppearances": 275, "correctedAndReReviewedAppearances": 5,
                "compatibility": "people/role-fixes/compatibility.json",
                "reviews": ["people/all-frames/" + p for p in review_paths],
                "correctionReviews": ["people/role-fixes/review.json", "people/role-fixes/review-prop-depth.json"]},
        "player": {"variants": 2, "stages": 8, "appearances": 16, "frames": 2560,
                   "review": "people/player-ages/review.json",
                   "scope": "Established A/B appearances across all eight stages, not every custom hair/color combination. The role correction changes only two conditional NPC branches; player profiles and human renderer are unchanged."},
        "dog": {"compositePoses": 40, "worldScenes": 2,
                "review": "people/player-ages/dog-capture.json",
                "scope": "Fixed-pose production rendering, not a path-timing or collision play-through."},
        "specialGestures": {"states": 32, "gallery": "people/special-gestures/index.html",
                            "compatibility": "people/special-gestures/final-source-compatibility.json",
                            "scope": "Writing, shooting, painting, trumpet and clarinet poses plus separately recorded scene-placement corrections. Not added to the standard-pose frame total."},
        "rooms": {"count": 70, "review": "rooms/review.json",
                  "scope": "All fixed-NPC room images at 3732366 remain applicable: final role correction affects only experience-spawned characters. Conditional scenes are separately reviewed."},
        "overlap": "Selected-pose catalog and 12 representative sheets are earlier overlapping inspections, not additional unique frames. Special gestures and continuous play are separate records.",
    }
    write_json("visual-review.json", certificate)
    write_json("people/final-manifest.json", {"sourceCommit": FINAL, "appearances": 280,
               "identities": certificate["npc"]["identities"], "frames": 44800, "profiles": entries})

    style = "body{font:16px/1.7 system-ui,sans-serif;margin:24px auto;padding:0 20px;max-width:1600px;background:#f5f3ec;color:#263b3b}a{color:#12635c}img{display:block;max-width:100%;height:auto;image-rendering:pixelated}details{padding:12px 0;border-bottom:1px solid #bcc7b6}summary{cursor:pointer}input{font:inherit;padding:8px;width:min(90%,500px)}nav{display:flex;gap:20px;flex-wrap:wrap}figure{margin:12px 0}.muted{color:#52645e}"
    html = [f'<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>全人物の動作確認</title><style>{style}</style></head><body>',
            '<h1>全人物の動作確認</h1><nav><a href="../index.html">変更前後へ</a><a href="#player">主人公</a><a href="#npc">全NPC</a><a href="#dog">犬の散歩</a><a href="special-gestures/index.html">授業・部活などの動き</a><a href="../visual-review.json">確認記録</a></nav>',
            '<p>本番のドット描画を使用しています。各シートは8方向×20姿勢＝160コマです。左半分は待機・歩行4・走行4・自転車1、右半分は自転車3・着席・読書2・犬散歩4。列は下・右下・右・右上・上・左上・左・左下です。</p>',
            '<p>NPC全280外見44,800コマと、主人公2タイプ×8段階2,560コマを個別に確認。途中で見つかった同僚・姉の年齢と衣装の不一致は修正後の画像に差し替えて表示し、発見時の記録も保持しています。これは標準姿勢の一覧で、専用動作と通常の通しプレイは別の記録です。</p>',
            '<h2 id="player">主人公の年代別の姿</h2>']
    stages = {"prologue":"序章", "junior-high":"中学", "high-school":"高校・制服", "high-school-casual":"高校・私服", "university":"大学", "work":"社会人", "later-working":"中年", "later":"老後"}
    for item in player["profiles"]:
        label = ("主人公A" if item["variant"] == "type-a" else "主人公B") + " · " + stages[item["stage"]]
        src = "player-ages/" + item["file"]
        html.append(f'<details><summary>{escape(label)}</summary><a href="{src}"><img loading="lazy" src="{src}" alt="{escape(label)}の160コマ"></a></details>')
    html.extend(['<h2 id="npc">全NPCの外見</h2><label for="search">人物ID・年代で絞り込み</label><br><input id="search" type="search" placeholder="例：office、teacher、later"><p id="count">280外見</p><div id="profiles">'])
    for item in entries:
        label = f'{item["index"]:03d} · {item["identity"]} · ' + " / ".join(stages.get(s, s) for s in item["stages"])
        source = "最終版で再確認" if item["reviewSource"] == "91e3573" else "全コマ確認済み・最終版との同一性確認済み"
        html.append(f'<details data-search="{escape(label.lower())}"><summary>{escape(label)}</summary><p class="muted">{source}</p><a href="{item["file"]}"><img loading="lazy" src="{item["file"]}" alt="{escape(label)}の160コマ"></a></details>')
    html.extend(['</div><h2 id="dog">犬とリードのつながり</h2><p>8方向の待機・歩行4コマと町の2場面。人物の手、リード、首輪、地面への接地を確認した静止描画です。</p>'])
    for item in dog["images"]:
        src = "player-ages/" + item["file"]
        html.append(f'<details><summary>{escape(item["file"])}</summary><a href="{src}"><img loading="lazy" src="{src}" alt="犬散歩の実描画"></a></details>')
    html.append('<script>const search=document.querySelector("#search"),rows=[...document.querySelectorAll("#profiles details")];search.addEventListener("input",()=>{const q=search.value.trim().toLowerCase();let n=0;for(const row of rows){row.hidden=!row.dataset.search.includes(q);if(!row.hidden)n++}document.querySelector("#count").textContent=n+"外見"});</script></body></html>')
    (ROOT / "people/index.html").write_text("\n".join(html) + "\n")
    print(json.dumps({"npcAppearances":280,"npcIdentities":certificate["npc"]["identities"],"npcFrames":44800,"playerFrames":2560,"rooms":70,"imageHashCoverage":"passed"}))


if __name__ == "__main__":
    main()
