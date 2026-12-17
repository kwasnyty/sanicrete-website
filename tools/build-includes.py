#!/usr/bin/env python3
"""Copy the shared site menu and footer into every page.

  python3 tools/build-includes.py          rewrite every page whose menu/footer differs
  python3 tools/build-includes.py --check  list pages that differ, change nothing (exit 1 if any)

Sources:
  _includes/header.html  ->  each page's <header class="header">...</header>
  _includes/footer.html  ->  each page's <footer class="footer">...</footer>

The deploy workflow runs this before uploading, so the live site always gets the
shared menu and footer even if a page was copied from an old one. Run it locally
after editing a file in _includes/ so the repo matches what goes live.

Skipped: pages without the element (redirect stubs, inbox.html) and elements
marked data-include="custom" (food-processing/flooring.html, the Ads landing page).
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {".git", ".github", ".claude", "_includes", "tools", "node_modules"}

PARTS = {
    "header": re.compile(r'<header class="header"[^>]*>.*?</header>', re.S),
    "footer": re.compile(r'<footer class="footer"[^>]*>.*?</footer>', re.S),
}

# Extra legal link shown only on the legal pages themselves.
SMS_LINK = ' <a href="{{root}}sms-terms.html">SMS Terms and Conditions</a> |'
LEGAL_EXTRA = {"privacy.html": SMS_LINK, "sms-terms.html": SMS_LINK}

# Menu item highlighted for each section folder.
SECTION_ACTIVE = {"blog": "blog.html", "products": "Products", "industries": "Industries"}
# Top-level pages that highlight nothing.
NO_ACTIVE = {"index.html", "404.html", "thanks.html", "privacy.html", "sms-terms.html"}


def load(name):
    text = open(os.path.join(ROOT, "_includes", name + ".html"), encoding="utf-8").read()
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)  # ignore the instructions comment
    found = PARTS[name].search(text)
    if not found:
        sys.exit(f"build-includes: no <{name}> element in _includes/{name}.html")
    return found.group(0)


def root_for(rel):
    if rel == "404.html":
        return "/"  # 404 is served at any path, so links must be absolute
    return "../" * rel.count("/")


def mark_active(header, rel):
    if "/" in rel:
        target = SECTION_ACTIVE.get(rel.split("/")[0])
    else:
        target = None if rel in NO_ACTIVE else rel
    if not target:
        return header
    if target.endswith(".html"):
        pat = r'(<a href="(?:\{\{root\}\})?' + re.escape(target) + r'" class="nav-link)'
    else:  # a dropdown label such as Products
        pat = r'(<a href="#" class="nav-link)(?=">' + re.escape(target) + r' )'
    return re.sub(pat, r"\1 active", header, count=1)


def render(name, partial, rel):
    out = partial
    if name == "header":
        out = mark_active(out, rel)
    else:
        out = out.replace("{{legal_extra}}", LEGAL_EXTRA.get(rel, ""))
    return out.replace("{{root}}", root_for(rel))


def pages():
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for name in sorted(filenames):
            if name.endswith(".html"):
                path = os.path.join(dirpath, name)
                yield path, os.path.relpath(path, ROOT).replace(os.sep, "/")


def main():
    check = "--check" in sys.argv
    partials = {name: load(name) for name in PARTS}
    changed, custom, missing = [], set(), {name: [] for name in PARTS}
    for path, rel in pages():
        html = open(path, encoding="utf-8").read()
        new = html
        for name, rx in PARTS.items():
            found = rx.search(new)
            if not found:
                missing[name].append(rel)
                continue
            if 'data-include="custom"' in found.group(0)[:200]:
                custom.add(rel)
                continue
            want = render(name, partials[name], rel)
            new = new[: found.start()] + want + new[found.end():]
        if new != html:
            changed.append(rel)
            if not check:
                with open(path, "w", encoding="utf-8") as f:
                    f.write(new)
    verb = "differ" if check else "updated"
    print(f"build-includes: {len(changed)} page(s) {verb}" + (": " + ", ".join(changed) if changed else ""))
    if custom:
        print("build-includes: kept custom menu/footer: " + ", ".join(sorted(custom)))
    no_track = [rel for path, rel in pages()
                if "scTrack(" in open(path, encoding="utf-8").read()
                and "function scTrack" not in open(path, encoding="utf-8").read()]
    if no_track:
        print("build-includes: WARNING phone/chat clicks not tracked (no scTrack script): " + ", ".join(no_track))
    for name, rels in missing.items():
        if rels:
            print(f"build-includes: no {name}: " + ", ".join(rels))
    if check and changed:
        sys.exit(1)


if __name__ == "__main__":
    main()
