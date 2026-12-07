"""Record a completed e2e-full-life run; refuses partial/resumed/failed runs."""

import argparse
from collections import Counter
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import re
import shutil


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("run_directory", type=Path)
    parser.add_argument("run_log", type=Path)
    parser.add_argument("source_commit")
    parser.add_argument("output_directory", type=Path)
    args = parser.parse_args()
    assert re.fullmatch(r"[0-9a-f]{40}", args.source_commit)
    actions = json.loads((args.run_directory / "actions.json").read_text())
    assert actions[-1]["kind"] == "finished"
    assert not any(row["kind"] == "failure" for row in actions)
    finished = actions[-1]
    assert finished["runMode"] == "new-game"
    audit = finished["audit"]
    expected = ["junior-high", "high-school", "university", "work", "later"]
    assert [row["stage"] for row in audit["stageTransitions"]] == expected
    assert not audit["invalid"]
    assert all(audit[k] > 0 for k in ["walking", "running", "riding", "seated"])
    assert "PASS complete real-input life:" in args.run_log.read_text()
    target = args.output_directory
    target.mkdir(parents=True, exist_ok=False)
    for source in sorted(args.run_directory.iterdir()):
        if source.is_file():
            shutil.copyfile(source, target / source.name)
    shutil.copyfile(args.run_log, target / "run.log")
    counts = Counter(row["type"] for row in audit["events"])
    report = {
        "sourceCommit": args.source_commit, "status": "passed",
        "script": "game/scripts/e2e-full-life.mjs", "runMode": "new-game",
        "durationMs": finished["durationMs"], "finalPhase": finished["state"]["phase"],
        "stageOrder": expected, "areas": audit["areas"], "actions": len(actions),
        "eventCounts": dict(counts), "trainJourneys": sum(row["kind"] == "train" for row in actions),
        "frameCounts": {"total": audit["frames"], **{k:audit[k] for k in ["walking", "running", "riding", "seated"]}},
        "invalid": audit["invalid"], "errors": [],
        "errorEvidence": "The script asserts errors=[] immediately before recording the finished action and printing PASS.",
        "choices": finished["state"]["choices"],
        "method": "New game from title. Ordinary keyboard and pointer UI; no assigned player positions, fabricated progress, collision overrides or time scaling. Observed game frames are not distinct animation cels.",
        "limitations": "One continuous complete choice route, not every combination of story choices.",
        "files": [{"file":p.name,"sha256":sha256(p.read_bytes()).hexdigest()} for p in sorted(target.iterdir()) if p.is_file()],
    }
    (target / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    seconds = report["durationMs"] / 1000
    duration = f"{int(seconds//60)}分{seconds%60:.3f}秒"
    images = [("stage-junior-high.png","中学"),("stage-high-school.png","高校"),("stage-university.png","大学"),("stage-work.png","社会人"),("stage-later.png","中年・老後"),("bicycle-real-input.png","実キー操作による自転車"),("finished.png","人生の振り返り")]
    html = ['<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>最初から最後までの通しプレイ</title><style>body{font:16px/1.7 system-ui,sans-serif;margin:24px auto;padding:0 20px;max-width:1280px;background:#f5f3ec;color:#263b3b}a{color:#12635c}img{display:block;max-width:100%;height:auto;image-rendering:pixelated}details{padding:12px 0;border-bottom:1px solid #bcc7b6}summary{cursor:pointer}code{word-break:break-all}</style></head><body><h1>最初から最後までの通しプレイ</h1><p><a href="../index.html">修正前後へ戻る</a> · <a href="/">本編を開く</a> · <a href="report.json">確認記録</a> · <a href="actions.json">操作記録</a></p>',
            f'<p>ソース <code>{args.source_commit}</code>。新規ゲームから中学→高校→大学→社会人→中年・老後→人生の振り返りまで、{duration}で完走しました。</p>',
            f'<p>{len(audit["areas"])}エリア、出入口{counts["portal"]}回、列車{report["trainJourneys"]}回。徒歩・走行・自転車・着席を実操作で確認し、通常状態での不正な地面位置は0、未捕捉のブラウザー例外は0でした。</p>',
            '<p>通常のキー・クリック・UIで進めています。座標や進行状態の代入、時間倍率の変更はしていません。一つの選択経路を通した確認であり、全分岐の全組合せを試したという意味ではありません。</p>']
    for filename, label in images:
        if (target / filename).exists():
            html.append(f'<details{" open" if filename == "finished.png" else ""}><summary>{escape(label)}</summary><a href="{filename}"><img loading="lazy" src="{filename}" alt="{escape(label)}の実プレイ画面"></a></details>')
    html.append('</body></html>')
    (target / "index.html").write_text("\n".join(html) + "\n")
    print(json.dumps({"sourceCommit":args.source_commit,"duration":duration,"areas":len(audit["areas"]),"portals":counts["portal"],"trains":report["trainJourneys"],"actions":len(actions)},ensure_ascii=False))


if __name__ == "__main__":
    main()
