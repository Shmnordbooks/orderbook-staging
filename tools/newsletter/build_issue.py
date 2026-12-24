"""Dealer newsletter builder (Outlook-safe email HTML). Normally started by run_month.py; see README.md."""
import argparse, calendar, datetime as dt, html, json, os, re, subprocess, sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = "Dealer News"   # newsletter name, override with --name
PORTAL = json.load(open(os.path.join(HERE, "config.json")))["portal"]
YT = "https://www.youtube.com/@RideShimano"

# ---------- palette (portal tokens) ----------
PAGE, SURF, CARD, LINE, COVER = "#0a0a0f", "#111118", "#16161f", "#1e1e2e", "#03030a"
TEXT, MUTED, SOFT, BLUE = "#e8e8f0", "#8a8aa0", "#b4b4c8", "#0082CA"
OK, OKBG, WARN, WARNBG, BAD, BADBG = "#00c896", "#0a2a22", "#ff9500", "#2b2110", "#ff3b5c", "#2b1218"
COND = "font-family:'Barlow Condensed','Arial Narrow',Arial,Helvetica,sans-serif;"
BODY = "font-family:'Barlow',Arial,Helvetica,sans-serif;"
T = 'role="presentation" cellpadding="0" cellspacing="0" border="0"'
e = html.escape

HG_LABEL = {"Dreailleur": "Derailleurs", "DiscBreakPads": "Disc brake pads", "HUBS": "Hubs", "DI2": "Di2 components",
            "SHIMANO TOOLS": "Shimano tools", "STI Shifters Sets": "STI shifter sets", "Chain": "Chains",
            "Crankset": "Cranksets", "Chainring": "Chainrings", "Freewheel": "Freewheels", "Pulley": "Pulleys",
            "Switch": "Di2 switches", "Bottom Bracket": "Bottom brackets", "Bracket Cover": "Bracket covers",
            "Battery Charger": "Battery chargers", "Parktool": "Park Tool", "Spare Parts": "Spare parts"}
EVENT_TYPE = {"pro": ("PRO RACE", BLUE), "triathlon": ("TRIATHLON", OK), "community": ("COMMUNITY", WARN),
              "local": ("LOCAL", SOFT), "gravel": ("GRAVEL", WARN), "mtb": ("MTB", OK)}
COUNTRY = {"UAE": "UAE", "QAT": "Qatar", "OMN": "Oman", "KSA": "Saudi Arabia", "SAU": "Saudi Arabia", "BHR": "Bahrain",
           "KWT": "Kuwait", "KAZ": "Kazakhstan", "UZB": "Uzbekistan", "EGY": "Egypt", "MAR": "Morocco", "TUR": "Türkiye"}


# ---------- data ----------
def extract(repo, rev, out):
    subprocess.run(["node", os.path.join(HERE, "extract.js"), repo, rev, out], check=True, stdout=subprocess.DEVNULL)
    return json.load(open(out))


def rev_before(repo, day):
    return subprocess.run(["git", "-C", repo, "log", "-1", "--format=%h", f"--before={day} 23:59"],
                          capture_output=True, text=True, check=True).stdout.strip()


def pdate(s):
    s = (s or "").strip()
    for f in ("%d %b %Y", "%Y-%m-%d", "%Y%m%d", "%d.%m.%Y", "%d/%m/%Y"):
        try:
            return dt.datetime.strptime(s, f).date()
        except ValueError:
            pass
    return None


def fmt(d):
    return f"{d.day} {d:%b %Y}"


def label(i):
    c, g = i["cat"], i["grp"]
    if c == "hardgoods":
        return HG_LABEL.get(g, g)
    if c == "shoes":
        return f"SH-{g} shoes" if re.match(r"^[A-Z]{2}\d", g) else g
    if c == "pedals":
        return f"{g} pedals"
    if c == "lazer":
        return f"Lazer {g.title() if g.isupper() else g} helmets"
    return f"PRO {g}"


def uniq(data):
    return {(i["cat"], i["code"]): i for i in data["items"]}


def stock_changes(old, now):
    """Balanced movement per product group: SKUs that came back AND SKUs that left stock."""
    o, n = uniq(old), uniq(now)
    g, t = defaultdict(Counter), Counter()
    for k, i in n.items():
        c = g[(i["cat"], label(i))]
        c["tot"] += 1; t["tot"] += 1
        if i["s"] == "a":
            c["have"] += 1; t["have"] += 1
        p = o.get(k)
        if not p:
            continue
        if p["s"] != "a" and i["s"] == "a":
            c["back"] += 1; t["back"] += 1
        elif p["s"] == "a" and i["s"] != "a":
            c["out"] += 1; t["out"] += 1
        elif p["s"] == "e" and i["s"] == "e":
            a, b = pdate(p["etd"]), pdate(i["etd"])
            if a and b and abs((b - a).days) >= 7:
                t["early" if b < a else "late"] += 1
    rows = sorted(((v["back"] + v["out"], k[1], v) for k, v in g.items() if v["back"] + v["out"]), key=lambda x: (-x[0], x[1]))[:8]
    return [(lab, v) for _, lab, v in rows], t


def alternatives(pairs, old, now):
    o, n = uniq(old), uniq(now)
    out = []
    for p in pairs:
        src = [k for k, i in n.items() if k[0] == p["cat"] and i["grp"] == p["from"]]
        dst = [i for k, i in n.items() if k[0] == p["cat"] and i["grp"] == p["to"]]
        lost = [k for k in src if k in o and o[k]["s"] == "a" and n[k]["s"] != "a"]
        have = sum(i["s"] == "a" for i in dst)
        if len(lost) < 3 or not dst or have / len(dst) < .6:
            continue
        left = sum(n[k]["s"] == "a" for k in src)
        why = "no longer available" if not left and all(n[k]["s"] == "u" for k in src) else ("some" if left / len(src) > .5 else "many") + " sizes sold out"
        out.append(dict(p, why=why, stock="Most sizes in stock", link=PORTAL + p["cat"] + ".html"))
    return out[:3]


def stock_line(items):
    if not items:
        return ("Ask us for availability", False)
    a = sum(1 for i in items if i["s"] == "a")
    if a == len(items):
        return ("All sizes in stock" if items[0]["cat"] in ("shoes", "lazer") else "In stock", True)
    if a:
        if items[0]["cat"] not in ("shoes", "lazer"):
            return ("In stock", True)
        return ("Most sizes in stock" if a / len(items) >= .6 else "Some sizes in stock", True)
    etds = sorted(d for d in (pdate(i["etd"]) for i in items if i["s"] == "e") if d)
    return ((f"ETD from {fmt(etds[0])}" if etds else "Currently N/A"), False)


SERIES = ["dura-ace", "ultegra", "105", "grx", "xtr", "deore xt", "deore", "cues", "r9370", "r9270"]
CORE = {"Dreailleur": "Derailleurs", "Crankset": "Cranksets", "Cassettes": "Cassettes", "Chain": "Chains", "STI Shifters Sets": "Shift/brake levers",
        "Brake Sets": "Disc brakes", "Wheels": "Wheels", "Shifters": "Shifters", "Rotors": "Rotors", "DiscBreakPads": "Brake pads", "Bottom Bracket": "Bottom brackets",
        "Chainring": "Chainrings", "HUBS": "Hubs"}


def top_picks(repo):
    """code -> rank from the portal's own Top Picks (2026 sales)."""
    js = ("global.window={};global.document={readyState:'loading',addEventListener(){},querySelector(){return null},getElementById(){return null}};"
          "try{require(process.argv[1])}catch(x){};process.stdout.write(JSON.stringify(window.TOP_PICKS||{}))")
    d = json.loads(subprocess.run(["node", "-e", js, os.path.abspath(os.path.join(repo, "top-picks.js"))], capture_output=True, text=True, check=True).stdout)
    return {g: [x["code"] for x in v.get("picks", [])] for g, v in d.items()}


def series_rank(i):
    t = (i["d1"] + " " + i["d2"] + " " + i["code"]).lower()
    for n, k in enumerate(SERIES + ["r91", "r92", "r81", "r71", "rx8", "m92", "m82", "m62"]):
        if k in t:
            return n if n < len(SERIES) else 5
    return 99


def nice(i):
    """catalog lines -> (model, what it is)"""
    a, b = i["d1"].strip(), i["d2"].strip()
    a = re.sub(r"\bw/o\b", "without", a).replace("Shift/Brake Lever R ", "Shift/Brake Lever Right ").replace("Shift/Brake Lever L ", "Shift/Brake Lever Left ").replace("Hydr ", "Hydraulic ").replace("w/ OGD", "").replace("Incl Spring/Split Pin 1 Pair", "1 pair")
    b = b.replace("Incl Spring/Split Pin 1 Pair", "1 pair, with spring and pin").replace(" w/LRing", "")
    m = re.match(r"^([A-Z]{1,3}-[A-Z0-9-]+)\s*(.*)$", b)
    return (b, a) if m or b.startswith("ST-") else (a, b)


def model_key(i):
    m = re.search(r"[A-Z]{1,3}-[A-Z]*\d{2,4}", i["d2"] + " " + i["d1"])
    return (i["grp"], m.group(0) if m else i["code"])


def pick(cands, n, per_group):
    out, seen, cnt = [], set(), Counter()
    for i in cands:
        k = model_key(i)
        if k in seen or cnt[i["grp"]] >= per_group:
            continue
        seen.add(k); cnt[i["grp"]] += 1; out.append(i)
        if len(out) == n:
            break
    return out


def order_lists(old, now, picks, y, m):
    o, n = uniq(old), uniq(now)
    hg = {c: i for (cat, c), i in n.items() if cat == "hardgoods" and i["grp"] in CORE}
    top_end = re.compile(r"R9\d{3}|M9\d{3}|CL9\d\d")
    upper = re.compile(r"R[89]\d{3}|M[89]\d{3}|CL[89]\d\d")
    best = []
    for g, avoid in (("Chain", None), ("Chain", upper), ("Cassettes", None), ("Cassettes", upper), ("DiscBreakPads", None),
                     ("Rotors", top_end), ("Dreailleur", top_end), ("Dreailleur", upper)):
        ok_ = [hg[c] for c in picks.get(g, []) if c in hg and hg[c]["s"] == "a" and hg[c] not in best and not (avoid and avoid.search(hg[c]["d2"]))][:3]
        if ok_:  # the three best sellers of the group take turns, so the list changes every month
            best.append(ok_[(m - 1) % len(ok_)])
    used = {i["code"] for i in best}
    top = {c for v in picks.values() for c in v}
    skip = re.compile(r"bolt|e-bike|unit|axle|adapter", re.I)
    ok = lambda i: not skip.search(i["d1"] + i["d2"]) and i["code"] not in used
    srt = lambda l: sorted(l, key=lambda i: (i["code"] not in top, series_rank(i), i["code"]))
    back = pick(srt([i for c, i in hg.items() if ok(i) and ("hardgoods", c) in o and o[("hardgoods", c)]["s"] != "a" and i["s"] == "a"]), 6, 1)
    first, last = dt.date(y, m, 1), dt.date(y, m, calendar.monthrange(y, m)[1])
    sided = re.compile(r"\b(left|right)\b|lever [LR]\b|\([LRF]\)|\b(front|rear)\b(?! derailleur)", re.I)
    coming = pick(srt([i for i in hg.values() if ok(i) and not sided.search(i["d1"] + " " + i["d2"]) and i["s"] == "e" and pdate(i["etd"]) and first <= pdate(i["etd"]) <= last]), 5, 2)
    return best, back, sorted(coming, key=lambda i: pdate(i["etd"]))


def order_list(items, right, foot):
    trs = []
    for i in items:
        a, b = nice(i)
        t, col = right(i)
        trs.append(f'<tr><td valign="middle" style="padding:11px 10px 11px 0;border-top:1px solid {LINE};">'
                   f'<div style="{BODY}font-size:15px;line-height:20px;font-weight:600;"><a href="{deep("hardgoods", i["code"])}" style="color:#ffffff;text-decoration:none;">{e(a)} <span style="color:{BLUE};">&rarr;</span></a></div>'
                   f'<div style="{BODY}font-size:13px;line-height:19px;color:{MUTED};">{e(b)} &nbsp;&middot;&nbsp; {i["code"]}</div></td>'
                   f'<td align="right" valign="middle" style="padding:11px 0;border-top:1px solid {LINE};{BODY}font-size:13px;font-weight:600;color:{col};white-space:nowrap;">{t}</td></tr>')
    return (f'<tr><td class="px" style="padding:4px 36px 0 36px;"><table {T} width="100%">{"".join(trs)}</table>'
            f'<div style="{BODY}font-size:13px;line-height:20px;color:{SOFT};padding-top:12px;">{foot}</div></td></tr>\n')


def family_items(now, cat, it):
    return [i for i in now["items"] if i["cat"] == cat and (i["code"] in it["codes"] if "codes" in it else i["grp"] == it["grp"])]


def month_plan(plan, y, m):
    """the entry of this month; after 2027 the same month of the last planned year is used again"""
    return plan.get(f"{y}-{m:02d}") or plan[max(k for k in plan if k.endswith(f"-{m:02d}"))]


def spotlight(plan, y, m, now, new_groups):
    """this month's picks; a pick that is (nearly) out of stock is replaced by the next month's one that is available"""
    keys, cur = sorted(plan), month_plan(plan, y, m)
    start = next(k for k, v in plan.items() if v is cur)
    order = keys[keys.index(start):] + keys[:keys.index(start)]
    out = []
    for cat, tag in (("shoes", "SHOES"), ("pedals", "PEDALS"), ("lazer", "HELMETS"), ("pro", "PRO")):
        for k in order:
            it = dict(plan[k][cat]); items = family_items(now, cat, it)
            if items and sum(i["s"] == "a" for i in items) / len(items) >= .3:
                break
        else:
            continue
        if k != start:
            print(f"NOTE {tag}: {plan[start][cat]['name']} is not in stock, replaced by {it['name']}")
        it["stock"], it["ok"] = stock_line(items)
        it["tag"] = tag
        it["new"] = it.get("grp") in new_groups or any(i.get("nw") for i in items)
        first = next(i["code"] for i in items if i["s"] == "a")
        it["link"] = deep("shoes", model=it["grp"]) if cat == "shoes" else deep(cat, first)
        out.append(it)
    return out


def new_models(old, now, skip, first_issue):
    """Models added to the catalogs since the last issue. Issue 1 has no 'last issue': newest models marked NEW."""
    known = {(i["cat"], i["grp"]) for i in old["items"]}
    res = []
    for cat, key, tag in (("shoes", "shoeNew", "SHOES"), ("pedals", "pedalNew", "PEDALS")):
        for g in now["meta"].get(key) or []:
            if g in skip or "Cleats" in g or (not first_issue and (cat, g) in known):
                continue
            items = [i for i in now["items"] if i["cat"] == cat and i["grp"] == g]
            if not items:
                continue
            nm = re.sub(r"^Bicycle Shoes ", "", items[0].get("name") or g)
            res.append((tag, nm, stock_line(items), deep(cat, model=g) if cat == "shoes" else deep(cat, next((i["code"] for i in items if i["s"] == "a"), items[0]["code"]))))
    shoes, pedals = [r for r in res if r[0] == "SHOES"], [r for r in res if r[0] == "PEDALS"]
    return shoes[:3] + pedals[:5 - len(shoes[:3])]


def load_js_array(path, var):
    src = open(path, encoding="utf-8").read()
    js = f"global.window={{}};{src};process.stdout.write(JSON.stringify(typeof {var}!=='undefined'?{var}:window.{var}))"
    return json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)


def all_events(repo):
    return sorted((x for x in load_js_array(os.path.join(repo, "events-data.js"), "SHIMANO_EVENTS") if pdate(x["start"])),
                  key=lambda x: x["start"])


def month_events(ev, y, m):
    first, last = dt.date(y, m, 1), dt.date(y, m, calendar.monthrange(y, m)[1])
    return [x for x in ev if pdate(x["start"]) <= last and pdate(x.get("end") or x["start"]) >= first]


def save_the_date(ev, y, m, shown):
    """Coming events in dealer countries that have none in the issue month."""
    last = dt.date(y, m, calendar.monthrange(y, m)[1])
    have = {x["country"] for x in shown}
    c = [x for x in ev if last < pdate(x["start"]) <= last + dt.timedelta(days=45)
         and x["country"] in ("KAZ", "UZB", "KSA", "BHR", "KWT", "QAT", "OMN", "UAE") and x["country"] not in have]
    out = []
    for x in c:
        if sum(z["country"] == x["country"] for z in out) < 1:
            out.append(x)
    return out[:3]


def highlights(ev, n=6):
    """at most n events: one per series, club/local rounds last, back in date order"""
    seen, one = set(), []
    for x in sorted(ev, key=lambda x: (x.get("type") == "local", x["start"])):
        k = " ".join(x["name"].split()[:2])
        if k not in seen:
            seen.add(k); one.append(x)
    return sorted(one[:n], key=lambda x: x["start"])


def latest_news(repo, today, story):
    """Shimano's own sources only, not older than 60 days; otherwise the hand-picked Shimano story."""
    best = None
    for n in load_js_array(os.path.join(repo, "news-data.js"), "SHIMANO_NEWS"):
        if not re.match(r"https://([a-z0-9-]+\.)*shimano\.com/", n.get("link", "")):
            continue
        for f in ("%B %d, %Y", "%d-%m-%Y", "%d %B %Y"):
            try:
                d = dt.datetime.strptime(n["date"].title(), f).date()
            except ValueError:
                continue
            if (today - d).days <= 60 and (not best or d > best[0]):
                best = (d, dict(n, kicker=fmt(d)))
    return best[1] if best else story


# ---------- email building blocks ----------
def deep(cat, code=None, model=None):
    """link that opens the product itself (handled by news-ticker.js / shimano-advisor.js in the Order Book)"""
    return f"{PORTAL}{cat}.html?skip=true&amp;" + (f"model={model}" if model else f"find={code}")


def bg(c):
    return f'bgcolor="{c}" style="background:{c};'


def chip(text, fg, back, size=11):
    return (f'<table {T} style="border-collapse:collapse;"><tr><td bgcolor="{back}" nowrap style="background:{back};'
            f'padding:4px 9px;{COND}font-size:{size}px;font-weight:700;letter-spacing:1px;color:{fg};text-transform:uppercase;">{text}</td></tr></table>')


def eyebrow(text, size=12):
    return (f'<table {T} style="border-collapse:collapse;"><tr>'
            f'<td width="28" valign="middle"><table {T} width="28"><tr><td height="2" bgcolor="{BLUE}" style="width:28px;height:2px;font-size:1px;line-height:2px;mso-line-height-rule:exactly;">&nbsp;</td></tr></table></td>'
            f'<td style="padding-left:10px;{COND}font-size:{size}px;font-weight:700;letter-spacing:3px;color:{BLUE};text-transform:uppercase;">{text}</td></tr></table>')


def section(num, title, sub=""):
    s = f'<div style="{BODY}font-size:14px;line-height:21px;color:{SOFT};padding-top:6px;">{sub}</div>' if sub else ""
    return (f'<tr><td class="px" style="padding:40px 36px 14px 36px;">{eyebrow(num)}'
            f'<div style="{COND}font-size:30px;line-height:32px;font-weight:800;color:#ffffff;text-transform:uppercase;padding-top:6px;">{title}</div>{s}</td></tr>\n')


def button(text, href, back=BLUE, fg="#ffffff"):
    return (f'<table {T} style="border-collapse:collapse;"><tr><td bgcolor="{back}" style="background:{back};padding:14px 28px;">'
            f'<a href="{href}" style="{COND}font-size:15px;font-weight:700;letter-spacing:1.5px;color:{fg};text-decoration:none;text-transform:uppercase;">{text}</a></td></tr></table>')


def arrow_link(text, href, size=14):
    return f'<a href="{href}" style="{BODY}font-size:{size}px;font-weight:600;color:{BLUE};text-decoration:none;">{text} &rarr;</a>'


def masthead(issue, month_name):
    return (f'<tr><td class="px" {bg(COVER)}padding:20px 36px;">'
            f'<table {T} width="100%"><tr>'
            f'<td style="{COND}font-size:20px;font-weight:800;letter-spacing:3px;color:#ffffff;text-transform:uppercase;">{e(NAME)}</td>'
            f'<td align="right" style="{COND}font-size:13px;font-weight:700;letter-spacing:2px;color:{MUTED};text-transform:uppercase;">No. {issue:02d} &nbsp;&middot;&nbsp; {month_name}</td>'
            '</tr></table></td></tr>\n')


def hero_image(img):
    return (f'<tr><td {bg(COVER)}"><a href="{PORTAL}"><img src="{img}" width="640" alt="{e(NAME)}" '
            'style="display:block;width:100%;max-width:640px;height:auto;border:0;"></a></td></tr>\n')


def hero(kicker, l1, l2, paras):
    ps = "".join(f'<div style="{BODY}font-size:16px;line-height:25px;color:{SOFT};padding-top:{18 if i == 0 else 12}px;">{p}</div>' for i, p in enumerate(paras))
    return (f'<tr><td class="px" {bg(COVER)}padding:36px 36px 40px 36px;">{eyebrow(kicker)}'
            f'<div class="h1" style="{COND}font-size:54px;line-height:54px;font-weight:900;color:#ffffff;text-transform:uppercase;padding-top:14px;">{l1}</div>'
            f'<div class="h1" style="{COND}font-size:54px;line-height:56px;font-weight:900;color:{BLUE};text-transform:uppercase;">{l2}</div>{ps}'
            f'<div style="font-size:0;line-height:0;height:26px;">&nbsp;</div>{button("Open the Order Book", PORTAL)}</td></tr>\n')


def hero_launch(month_name):
    return hero("Introducing &middot; Issue 01", e(NAME), "starts today.", [
        "Dear partner, happy New Year, and thank you for your orders and your trust in 2026." if "January" in month_name else "Dear partner,",
        "Welcome to the first issue of our new monthly newsletter. ",
        "Every month, one short email will bring you products worth a closer look, "
        "the PRO range and the events in your region."])


def hero_regular(month_name, t, n_events):
    return hero(month_name, "This month in", "the Order Book.", [
        "Products worth a closer look, best sellers you can order today, the events in your region and more from the PRO range."])





def glance(stats, title):
    cells = []
    for i, (num, lab) in enumerate(stats):
        pad = "padding:0 6px 0 0;" if i == 0 else ("padding:0 0 0 6px;" if i == len(stats) - 1 else "padding:0 6px;")
        cells.append(f'<td width="33%" valign="top" style="{pad}">'
                     f'<table {T} width="100%"><tr><td align="center" {bg(CARD)}border-top:3px solid {BLUE};padding:18px 4px;">'
                     f'<div style="{COND}font-size:40px;line-height:42px;font-weight:900;color:#ffffff;">{num}</div>'
                     f'<div style="{COND}font-size:13px;line-height:17px;font-weight:700;letter-spacing:1.5px;color:{MUTED};text-transform:uppercase;padding-top:8px;">{lab}</div>'
                     '</td></tr></table></td>')
    return (f'<tr><td class="px" style="padding:36px 36px 0 36px;">{eyebrow(title)}'
            f'<table {T} width="100%" style="margin-top:14px;"><tr>{"".join(cells)}</tr></table></td></tr>\n')


def stock_table(rows, t, since_d):
    td = f"padding:12px 10px;border-top:1px solid {LINE};{BODY}font-size:14px;"
    trs = []
    for lab, v in rows:
        trs.append(f'<tr><td valign="middle" style="{td}padding-left:14px;font-weight:600;color:{TEXT};">{e(lab)}</td>'
                   f'<td align="right" valign="middle" style="{td}font-weight:600;color:{OK if v["back"] else MUTED};">{"+" + str(v["back"]) if v["back"] else "0"}</td>'
                   f'<td align="right" valign="middle" style="{td}font-weight:600;color:{WARN if v["out"] else MUTED};">{"&minus;" + str(v["out"]) if v["out"] else "0"}</td>'
                   f'<td align="right" valign="middle" style="{td}padding-right:14px;color:{SOFT};">{100 * v["have"] // v["tot"]}%</td></tr>')
    th = f"{COND}font-size:12px;line-height:15px;font-weight:700;letter-spacing:1px;color:{MUTED};text-transform:uppercase;"
    heads = (("Product group", "left", "14px"), ("Back in stock", "right", "10px"), ("Left stock", "right", "10px"), ("Available now", "right", "10px"))
    return (f'<tr><td class="px" style="padding:4px 36px 0 36px;"><table {T} width="100%" style="border:1px solid {LINE};"><tr>'
            + "".join(f'<td align="{al}" valign="bottom" {bg(CARD)}padding:10px 10px 10px {pl};{th}">{h}</td>' for h, al, pl in heads)
            + "</tr>" + "".join(trs) + "</table>"
            f'<div style="{BODY}font-size:13px;line-height:20px;color:{SOFT};padding-top:12px;">On open ETD items, {t["late"]} delivery dates moved later and {t["early"]} moved earlier by a week or more. '
            'If you have backorders, check their dates in the Order Book.</div>'
            f'<div style="{BODY}font-size:12px;line-height:18px;color:{MUTED};padding-top:6px;">Number of SKUs, compared with {fmt(since_d)}. &ldquo;Left stock&rdquo; means now on ETD or N/A.</div></td></tr>\n')


def alt_block(alts):
    trs = "".join(
        f'<tr><td valign="middle" style="padding:12px 0;border-top:1px solid {LINE};">'
        f'<div style="{BODY}font-size:13px;line-height:19px;color:{MUTED};">{e(a["from_name"])}: {a["why"]}</div>'
        f'<div style="{BODY}font-size:15px;line-height:22px;color:{TEXT};">In stock instead: <a href="{a["link"]}" style="color:{BLUE};font-weight:600;text-decoration:none;">{e(a["to_name"])}</a> {e(a["kind"])}</div>'
        f'<div style="{BODY}font-size:13px;line-height:19px;font-weight:600;color:{OK};">{a["stock"]}</div></td></tr>' for a in alts)
    return (f'<tr><td class="px" style="padding:26px 36px 0 36px;"><div style="{COND}font-size:20px;line-height:24px;font-weight:800;color:#ffffff;text-transform:uppercase;padding-bottom:8px;">Missing sizes? Try these</div>'
            f'<table {T} width="100%">{trs}</table></td></tr>\n')


def offer_block(o):
    return (f'<tr><td class="px" style="padding:36px 36px 0 36px;"><table {T} width="100%"><tr><td {bg(BLUE)}padding:22px 24px;">'
            f'<div style="{COND}font-size:26px;line-height:28px;font-weight:900;color:#ffffff;text-transform:uppercase;">{e(o["title"])}</div>'
            f'<div style="{BODY}font-size:14px;line-height:21px;color:#ffffff;padding-top:6px;">{e(o["text"])} Valid until {fmt(pdate(o["until"]))}, in-stock items only.</div></td></tr></table></td></tr>\n')


def order_terms():
    rows = (("Minimum shipment", "&euro;7,500 of in-stock items per order."),
            ("ETD items", "You can add them to any order, but they do not count towards the minimum."),
            ("When they arrive", "Backorders are not shipped automatically. Add them to your next order."))
    return (f'<tr><td class="px" style="padding:4px 36px 0 36px;"><table {T} width="100%">' + "".join(
            f'<tr><td class="stack" width="170" valign="top" style="padding:11px 10px 0 0;border-top:1px solid {LINE};{BODY}font-size:14px;line-height:21px;font-weight:600;color:#ffffff;">{a}</td>'
            f'<td class="stack nob" valign="top" style="padding:11px 0;border-top:1px solid {LINE};{BODY}font-size:14px;line-height:21px;color:{SOFT};">{b}</td></tr>' for a, b in rows)
            + "</table></td></tr>\n")


def product_card(it, pad):
    nm = re.sub(r"\b((?:SH|PD)-[A-Z0-9]+)", r'<span style="white-space:nowrap;">\1</span>', e(it["name"]))
    head = chip("New", "#ffffff", BLUE, 10) if it["new"] else ""
    tag = (f'<table {T} style="border-collapse:collapse;"><tr>'
           + (f'<td style="padding-right:8px;">{head}</td>' if head else "")
           + f'<td style="{COND}font-size:12px;font-weight:700;letter-spacing:2.5px;color:{BLUE};">{it["tag"]}</td></tr></table>')
    fg, back = (OK, OKBG) if it["ok"] else (WARN, WARNBG)
    return (f'<td class="{"two" if it.get("hint") else "stack stack-pad"}" width="50%" valign="top" style="{pad}">'
            f'<table {T} width="100%" style="border:1px solid {LINE};">'
            f'<tr><td align="center" valign="middle" bgcolor="#ffffff" style="background:#ffffff;padding:0;">'
            f'<a href="{it["link"]}"><img src="{it["img"]}" width="276" alt="{e(it["name"])}" style="display:block;margin:0 auto;width:100%;max-width:100%;height:auto;border:0;"></a></td></tr>'
            f'<tr><td class="cardpad" {bg(CARD)}padding:16px 16px 18px 16px;">{tag}'
            f'<div class="pname" style="{COND}font-size:21px;line-height:23px;font-weight:800;color:#ffffff;text-transform:uppercase;padding-top:8px;">{nm}</div>'
            f'<div style="{BODY}font-size:13px;line-height:19px;color:{MUTED};padding-top:6px;padding-bottom:12px;">{e(it["desc"])}<br><span style="color:{TEXT};"><b>{it.get("hint", "Sell it to:")}</b> {e(it.get("sell", ""))}</span></div>'
            f'{chip(e(it["stock"]), fg, back)}'
            f'<div style="padding-top:12px;">{arrow_link("View" if it.get("hint") else "View in the Order Book", it["link"], 13)}</div></td></tr></table></td>')


PRO_TAG = {"pumps": "PUMPS", "minitools": "MINI TOOLS", "bartape": "BAR TAPE", "bottles": "BOTTLE CAGES", "bikestands": "STANDS", "toolbox": "TOOLBOXES",
           "torque": "TOOLS", "handlebars": "HANDLEBARS", "stems": "STEMS", "grips": "GRIPS", "mounts": "MOUNTS", "bags": "BAGS"}
PRO_RANGE = (("Cockpit", "handlebars, stems, bar tape, grips, computer mounts"), ("Saddles and seatposts", "road, MTB and women's saddles, dropper posts"),
             ("Workshop", "toolboxes, single tools, torque wrenches, repair stands"), ("On the bike", "pumps, mini tools, bottles, cages, bags"))


def pro_section(themes, now, issue):
    if not themes:
        return None
    n = {i["code"]: i for i in now["items"] if i["cat"] == "pro"}
    th = themes[(issue - 1) % len(themes)]
    items = [dict(x, tag=PRO_TAG.get(n[x["code"]]["grp"], "PRO"), new=False, stock="In stock", ok=True, link=deep("pro", x["code"]), hint="Tip:") for x in th["items"] if n.get(x["code"], {}).get("s") == "a"]
    items = items[:len(items) // 2 * 2]
    total = sum(i["s"] != "u" for i in n.values()) // 50 * 50
    td = f"padding:9px 0;border-top:1px solid {LINE};{BODY}font-size:14px;line-height:20px;"
    rng = "".join(f'<tr><td class="stack" width="170" valign="top" style="{td}font-weight:600;color:#ffffff;">{a}</td><td class="stack nob" valign="top" style="{td}color:{SOFT};">{b}</td></tr>' for a, b in PRO_RANGE)
    head = f'<tr><td class="px" style="padding:4px 36px 10px 36px;"><div style="{COND}font-size:20px;line-height:24px;font-weight:800;color:#ffffff;">{e(th["title"])}</div><div style="{BODY}font-size:13px;line-height:19px;color:{MUTED};padding-top:2px;">{e(th["sub"])}</div></td></tr>\n'
    tail = (f'<tr><td class="px" style="padding:22px 36px 0 36px;"><div style="{COND}font-size:20px;line-height:24px;font-weight:800;color:#ffffff;padding-bottom:8px;">The full PRO range</div>'
            f'<table {T} width="100%">{rng}</table><div style="padding-top:12px;">{arrow_link("Browse all PRO products", PORTAL + "pro.html?skip=true")}</div></td></tr>\n')
    return f"More than {total} products for the bike and the workshop. You may not know them all yet.", (head + spotlight_grid(items) if items else "") + tail


def also_new(models):
    """at most two more new models, as one line under the picks"""
    two = [m for t in ("SHOES", "PEDALS") for m in models if m[0] == t][:2]
    links = " &nbsp;&middot;&nbsp; ".join(f'<a href="{l}" style="color:{BLUE};font-weight:600;text-decoration:none;">{e(n)} &rarr;</a>' for _, n, _, l in two)
    return f'<tr><td class="px" style="padding:16px 36px 0 36px;{BODY}font-size:14px;line-height:22px;color:{SOFT};">Also new: &nbsp;{links}</td></tr>\n'


def spotlight_grid(items):
    rows = []
    for r in range(0, len(items), 2):
        last = r + 2 >= len(items)
        g = "0" if last else "12px"
        pair = items[r:r + 2]
        left = product_card(pair[0], f"padding:0 6px {g} 0;")
        right = product_card(pair[1], f"padding:0 0 {g} 6px;") if len(pair) > 1 else '<td width="50%"></td>'
        rows.append(f"<tr>{left}{right}</tr>")
    return f'<tr><td class="px" style="padding:4px 36px 0 36px;"><table {T} width="100%">{"".join(rows)}</table></td></tr>\n'


def new_list(models):
    trs = []
    for tag, nm, (stock, ok), link in models:
        fg = OK if ok else WARN
        trs.append(f'<tr><td width="70" valign="middle" style="padding:11px 0;border-top:1px solid {LINE};{COND}font-size:12px;font-weight:700;letter-spacing:2px;color:{BLUE};">{tag}</td>'
                   f'<td valign="middle" style="padding:11px 10px;border-top:1px solid {LINE};"><a href="{link}" style="{BODY}font-size:14px;font-weight:600;color:{TEXT};text-decoration:none;">{e(nm)}</a></td>'
                   f'<td align="right" valign="middle" style="padding:11px 0;border-top:1px solid {LINE};{BODY}font-size:12px;font-weight:600;color:{fg};white-space:nowrap;">{e(stock)}</td></tr>')
    return f'<tr><td class="px" style="padding:4px 36px 0 36px;"><table {T} width="100%">{"".join(trs)}</table></td></tr>\n'


def news_block(n):
    img = n.get("img")
    pic = (f'<tr><td><a href="{n["link"]}"><img src="{img}" width="568" alt="" style="display:block;width:100%;height:auto;border:0;"></a></td></tr>' if img else "")
    return (f'<tr><td class="px" style="padding:4px 36px 0 36px;"><table {T} width="100%" style="border:1px solid {LINE};">{pic}'
            f'<tr><td {bg(CARD)}border-left:3px solid {BLUE};padding:20px 22px;">'
            f'<div style="{COND}font-size:12px;font-weight:700;letter-spacing:2.5px;color:{BLUE};text-transform:uppercase;">{e(n["kicker"])}</div>'
            f'<div style="{COND}font-size:24px;line-height:27px;font-weight:800;color:#ffffff;padding-top:6px;">{e(n["title"])}</div>'
            f'<div style="{BODY}font-size:14px;line-height:22px;color:{SOFT};padding-top:8px;padding-bottom:12px;">{e(n["excerpt"])}</div>'
            f'{arrow_link("Read the full story", n["link"])}</td></tr></table></td></tr>\n')


def events_block(ev, link=True):
    trs = []
    for x in ev:
        s, en = pdate(x["start"]), pdate(x.get("end") or x["start"])
        day = f"{s.day}" if s == en else f"{s.day}&ndash;{en.day}" if s.month == en.month else f"{s.day}+"
        t, col = EVENT_TYPE.get(x.get("type", ""), ("", SOFT))
        t = e(x.get("label") or t).upper()
        if x.get("tbc"):
            t = ""
        place = f'{e(x.get("city", ""))}, {COUNTRY.get(x.get("country", ""), x.get("country", ""))}'
        if x.get("tbc"):
            place += " &middot; date to be confirmed"
        trs.append(
            f'<tr><td width="64" align="center" valign="middle" {bg(CARD)}padding:10px 4px;border-top:4px solid {SURF};">'
            f'<div style="{COND}font-size:{24 if s == en else 18}px;line-height:24px;font-weight:900;color:#ffffff;white-space:nowrap;">{day}</div>'
            f'<div style="{COND}font-size:11px;font-weight:700;letter-spacing:2px;color:{BLUE};text-transform:uppercase;">{s:%b}</div></td>'
            f'<td valign="middle" {bg(CARD)}padding:10px 14px;border-top:4px solid {SURF};">'
            f'<a href="{e(x.get("url", PORTAL))}" style="{BODY}font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">{e(x["name"])}</a>'
            f'<div style="{BODY}font-size:13px;color:{MUTED};padding-top:2px;">{place}</div></td>'
            f'<td class="hide-m" align="right" valign="middle" {bg(CARD)}padding:10px 14px;border-top:4px solid {SURF};{COND}font-size:12px;font-weight:700;letter-spacing:1.5px;color:{col};white-space:nowrap;">{t}</td></tr>')
    return (f'<tr><td class="px" style="padding:4px 36px 0 36px;"><table {T} width="100%">{"".join(trs)}</table>' +
            (f'<div style="padding-top:12px;">{arrow_link(link, PORTAL)}</div>' if link else "") + '</td></tr>\n')


def videos_block(vids):
    v = vids[0]
    href = f"https://www.youtube.com/watch?v={v['id']}"
    return (f'<tr><td class="px" style="padding:4px 36px 0 36px;"><table {T} width="100%" style="border:1px solid {LINE};">'
            f'<tr><td><a href="{href}"><img src="https://img.youtube.com/vi/{v["id"]}/maxresdefault.jpg" width="566" alt="{e(v["title"])}" style="display:block;width:100%;height:auto;border:0;"></a></td></tr>'
            f'<tr><td {bg(CARD)}padding:16px 18px;"><div style="{BODY}font-size:16px;line-height:22px;font-weight:600;color:#ffffff;">{e(v["title"])}</div>'
            f'<div style="padding-top:6px;"><a href="{href}" style="{BODY}font-size:14px;font-weight:600;color:{BLUE};text-decoration:none;">&#9654; Watch on YouTube</a></div></td></tr></table></td></tr>\n')


def cta_and_footer(next_month):
    return (f'<tr><td style="padding-top:44px;font-size:0;line-height:0;">&nbsp;</td></tr>'
            f'<tr><td class="px" align="center" {bg(BLUE)}padding:34px 36px;">'
            f'<div style="{COND}font-size:28px;line-height:30px;font-weight:900;color:#ffffff;text-transform:uppercase;">Ready for your next order?</div>'
            f'<div style="{BODY}font-size:14px;line-height:21px;color:#e6f3fb;padding:8px 0 18px 0;">Build it in the Order Book, or reply to this email with item codes and quantities.</div>'
            f'<table {T} align="center" style="border-collapse:collapse;"><tr><td bgcolor="{COVER}" style="background:{COVER};padding:14px 30px;">'
            f'<a href="{PORTAL}" style="{COND}font-size:15px;font-weight:700;letter-spacing:1.5px;color:#ffffff;text-decoration:none;text-transform:uppercase;">Go to the Order Book</a></td></tr></table></td></tr>\n'
            f'<tr><td class="px" {bg(COVER)}padding:28px 36px 32px 36px;">'
            f'<div style="{COND}font-size:16px;font-weight:800;letter-spacing:3px;color:#ffffff;text-transform:uppercase;">{e(NAME)}</div>'
            f'<div style="{BODY}font-size:12px;line-height:19px;color:{MUTED};padding-top:10px;">'
            f'Next issue: early {next_month}. Questions about an order or the Order Book? Just reply to this email.<br><br>'
            "You are receiving this as one of our dealer partners. If you would rather not receive it, reply with "
            "&ldquo;Unsubscribe&rdquo; and we will take you off the list.<br><br>"
            f'<a href="{PORTAL}" style="color:{MUTED};text-decoration:underline;">Order Book</a> &nbsp;&middot;&nbsp; '
            f'<a href="{YT}" style="color:{MUTED};text-decoration:underline;">#RideShimano</a></div></td></tr>\n')


HEAD = """<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<!--[if mso]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<!--[if !mso]><!--><link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800;900&family=Barlow:wght@400;500;600&display=swap" rel="stylesheet"><!--<![endif]-->
<title>__TITLE__</title>
<style>
  body { margin:0; padding:0; background:#0a0a0f; }
  table { border-collapse:collapse; mso-table-lspace:0; mso-table-rspace:0; }
  img { border:0; display:block; -ms-interpolation-mode:bicubic; }
  a { color:#0082CA; }
  @media only screen and (max-width:660px) {
    .container { width:100% !important; }
    .px { padding-left:20px !important; padding-right:20px !important; }
    .stack { display:block !important; width:100% !important; }
    .stack-pad { padding:0 0 12px 0 !important; }
    .two .cardpad { padding:12px 10px 14px 10px !important; }
    .two .pname { font-size:15px !important; line-height:18px !important; }
    .two table { table-layout:fixed; }
    .h1 { font-size:40px !important; line-height:40px !important; }
    .hide-m { display:none !important; }
    .nob { border-top:0 !important; padding-top:2px !important; }
  }
</style>
</head>
<body bgcolor="#0a0a0f" style="margin:0;padding:0;background:#0a0a0f;">
<div style="display:none;mso-hide:all;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#0a0a0f;">__PRE__ &nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0a0a0f" style="background:#0a0a0f;">
<tr><td align="center" style="padding:24px 10px;">
<table role="presentation" class="container" width="640" cellpadding="0" cellspacing="0" border="0" bgcolor="#111118" style="width:640px;max-width:640px;background:#111118;">
"""
FOOT = "</table>\n</td></tr>\n</table>\n</body>\n</html>\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True)
    ap.add_argument("--month", required=True, help="YYYY-MM of the issue")
    ap.add_argument("--issue", type=int, required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--since", help="YYYY-MM-DD of the stock snapshot to compare with")
    ap.add_argument("--name", default=NAME)
    ap.add_argument("--draft", action="store_true", help="add a DRAFT banner")
    a = ap.parse_args()

    globals()["NAME"] = a.name
    y, m = map(int, a.month.split("-"))
    plan = json.load(open(os.path.join(HERE, "plan.json")))
    mp = month_plan(plan, y, m)
    month_name = f"{calendar.month_name[m]} {y}"
    nm_y, nm_m = (y + 1, 1) if m == 12 else (y, m + 1)
    next_month = f"{calendar.month_name[nm_m]} {nm_y}"
    since = dt.date.fromisoformat(a.since) if a.since else dt.date.today() - dt.timedelta(days=31)
    rev = rev_before(a.repo, since.isoformat())
    tmp = os.path.join(HERE, ".cache"); os.makedirs(tmp, exist_ok=True)
    old = extract(a.repo, rev, os.path.join(tmp, "old.json"))
    now = extract(a.repo, "WORK", os.path.join(tmp, "now.json"))

    today = dt.date.today()
    load = lambda f, d: json.load(open(os.path.join(HERE, f))) if os.path.exists(os.path.join(HERE, f)) else d
    rows, t = stock_changes(old, now)
    alts = alternatives(load("alternatives.json", {"pairs": []})["pairs"], old, now)
    new_groups = set((now["meta"].get("shoeNew") or []) + (now["meta"].get("pedalNew") or []))
    spot = spotlight(plan, y, m, now, new_groups)
    models = new_models(old, now, {x.get("grp") for x in spot} | ({"RC810"} if any(x.get("grp") == "RC910" for x in spot) else set()), a.issue == 1)
    ev = all_events(a.repo)
    events = [x for x in month_events(ev, y, m) if pdate(x.get("end") or x["start"]) >= today]
    later = save_the_date(ev, y, m, events)
    news = latest_news(a.repo, today, None)
    vids = [mp["video"]]
    offer = load("offer.json", None)
    if offer and pdate(offer["until"]) < max(today, dt.date(y, m, 1)):
        offer = None
    mn = calendar.month_name[m]
    pre = f"Best sellers in stock, {len(events)} events in {mn} and PRO products worth stocking."
    if a.issue == 1:
        pre = "Our new monthly newsletter starts today. " + pre
    out = [HEAD.replace("__TITLE__", e(f"{NAME} - No. {a.issue:02d} - {month_name}")).replace("__PRE__", e(pre)), masthead(a.issue, month_name)]
    if a.draft:
        out.append(f'<tr><td align="center" {bg(WARNBG)}padding:9px 16px;{COND}font-size:12px;font-weight:700;letter-spacing:2px;color:{WARN};text-transform:uppercase;">Draft &middot; for review &middot; not sent</td></tr>\n')
    out += [hero_image(PORTAL + mp["hero"]),
            hero_launch(month_name) if a.issue == 1 else hero_regular(month_name, t, len(events))]
    if offer:
        out.append(offer_block(offer))
    k = [0]
    def add(title, sub, block):
        k[0] += 1
        out.append(section(f"{k[0]:02d}", title, sub) + block)
    add("Product picks", "One shoe, one pedal, one helmet and one PRO product worth a closer look.", spotlight_grid(spot) + (also_new(models) if models else ""))
    best, back, coming = order_lists(old, now, top_picks(a.repo), y, m)
    stk = lambda i: ("In stock", OK)
    if best:
        add("Best sellers, in stock", "Top sellers of 2026, from Dura-Ace to everyday service parts. Tap a product to open it." if a.issue == 1 else "Top sellers from road, MTB and everyday service. Tap a product to open it.", order_list(best, stk, "<b style=\"color:#ffffff;\">Short on time?</b> Reply to this email with the item codes and quantities, and we will prepare your order."))
    if events:
        add(f"Events in {mn}", "", events_block(highlights(events), f"See all {len(events)} events in the Order Book"))
    if later:
        out.append(f'<tr><td class="px" style="padding:26px 36px 8px 36px;{COND}font-size:20px;line-height:24px;font-weight:800;color:#ffffff;text-transform:uppercase;">Save the date</td></tr>\n' + events_block(later, False))
    out_pro = pro_section([mp["focus"]], now, 1)
    if out_pro:
        add("Discover PRO", *out_pro)
    tips = [mp["tip"]]
    if tips:
        tp = tips[0]
        add("Dealer tip", "", f'<tr><td class="px" style="padding:4px 36px 0 36px;"><table {T} width="100%"><tr><td {bg(CARD)}border-left:3px solid {OK};padding:20px 22px;">'
            f'<div style="{COND}font-size:22px;line-height:26px;font-weight:800;color:#ffffff;">{e(tp["title"])}</div>'
            f'<div style="{BODY}font-size:14px;line-height:22px;color:{SOFT};padding-top:8px;">{e(tp["text"])}</div></td></tr></table></td></tr>\n')
    if news:
        add("From Shimano", "", news_block(news))
    if vids:
        add("Watch", "One video from the official #RideShimano channel.", videos_block(vids))
    add("Before you order", "", order_terms())
    out += [cta_and_footer(next_month), FOOT]
    open(a.out, "w", encoding="utf-8").write("".join(out))
    print(f"wrote {a.out} | vs {rev} | {dict(t)} | alts {len(alts)} | models {len(models)} | events {len(events)}+{len(later)} | videos {len(vids)}")


if __name__ == "__main__":
    main()
