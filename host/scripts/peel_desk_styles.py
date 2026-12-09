from pathlib import Path
import re

# Sibling product face (override with PULSETEXT_PUBLIC if the folder lives elsewhere)
ROOT = Path(__file__).resolve().parents[3] / "PulseTEXT-back" / "public"
if not ROOT.is_dir():
    import os

    ROOT = Path(os.environ.get("PULSETEXT_PUBLIC", ROOT))
src_path = ROOT / "styles.css"
css = src_path.read_text(encoding="utf-8")

def split_rules(css: str):
    rules, buf, depth = [], [], 0
    for c in css:
        buf.append(c)
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                rules.append("".join(buf))
                buf = []
    if buf:
        rules.append("".join(buf))
    return rules

OPS = (".ops-", ".desk-", "#login", ".ops-page", ".ops-main", ".ops-hero", ".ops-login")
OVERLAY = (".overlay-", "#overlay", ".obs-")
MODAL = (".modal", ".howto", ".settings", ".tts-", "#tts", "#settings", "#howto", ".taste-")

def bucket(rule: str) -> str:
    head = rule.split("{", 1)[0]
    if head.strip().startswith("@") or re.match(r"\s*(:root|\*|html|body)\b", head):
        return "base"
    if any(k in head for k in OPS):
        return "ops"
    if any(k in head for k in OVERLAY):
        return "overlay"
    if any(k in head for k in MODAL):
        return "modals"
    return "base"

rules = split_rules(css)
buckets = {"base": [], "ops": [], "overlay": [], "modals": []}
for r in rules:
    buckets[bucket(r)].append(r)

out = ROOT / "styles"
out.mkdir(exist_ok=True)
counts = {}
for name, parts in buckets.items():
    text = "".join(parts).strip() + "\n"
    # inject focus-visible into base once
    if name == "base" and "focus-visible" not in text:
        text = text.replace(
            "input:focus,\nselect:focus,\ntextarea:focus {\n  outline: none;\n  border-color: rgba(255, 59, 92, 0.55);\n}",
            "input:focus,\nselect:focus,\ntextarea:focus {\n  outline: none;\n  border-color: rgba(255, 59, 92, 0.55);\n}\n\ninput:focus-visible,\nselect:focus-visible,\ntextarea:focus-visible,\nbutton:focus-visible,\na.btn:focus-visible,\na.ghost:focus-visible {\n  outline: 2px solid var(--accent);\n  outline-offset: 2px;\n}",
        )
    (out / f"{name}.css").write_text(text, encoding="utf-8")
    counts[name] = text.count("\n")

shell = """/* Desk styles — split modules. Rebuild: python scripts/peel_desk_styles.py */
@import url(\"./styles/base.css\");
@import url(\"./styles/ops.css\");
@import url(\"./styles/overlay.css\");
@import url(\"./styles/modals.css\");
"""
src_path.write_text(shell, encoding="utf-8")
print(counts)
print("shell lines", shell.count("\n"))
