"""Build the newsletter of a month: python3 -I run_month.py --repo <clone of Shmnordbooks/orderbook> --out <folder> [--month YYYY-MM]
Writes dealer-news-NN-month-year.eml (Outlook draft) and ...-preview.html, then checks both."""
import argparse, calendar, datetime as dt, email, os, re, subprocess, sys, json
from email.policy import default
H = os.path.dirname(os.path.abspath(__file__))
a = argparse.ArgumentParser(); a.add_argument("--repo", required=True); a.add_argument("--out", required=True); a.add_argument("--month")
a = a.parse_args(); t = dt.date.today(); y, m = map(int, (a.month or f"{t:%Y-%m}").split("-"))
no = (y - 2027) * 12 + m; since = t - dt.timedelta(days=31); os.makedirs(a.out, exist_ok=True)
sh = lambda *c: subprocess.run(c, check=True, text=True, capture_output=True).stdout
if sh("git", "-C", a.repo, "rev-parse", "--is-shallow-repository").strip() == "true":
    sh("git", "-C", a.repo, "fetch", "-q", f"--shallow-since={since - dt.timedelta(days=14)}", "origin", "main")
base = os.path.join(a.out, f"dealer-news-{no:02d}-{calendar.month_name[m].lower()}-{y}")
print(sh(sys.executable, "-I", H + "/build_issue.py", "--repo", a.repo, "--month", f"{y}-{m:02d}", "--issue", str(no), "--since", str(since), "--out", base + ".html"))
plan = json.load(open(H + "/plan.json")); mp = plan.get(f"{y}-{m:02d}") or plan[max(k for k in plan if k.endswith(f"-{m:02d}"))]
subj = f"Dealer News No. {no:02d}: best sellers in stock and the PRO range" if no == 1 else f"Dealer News No. {no:02d}: {calendar.month_name[m]} best sellers and PRO picks"
print(sh(sys.executable, "-I", H + "/pack.py", base + ".html", subj)); os.remove(base + ".html")
msg = email.message_from_bytes(open(base + ".eml", "rb").read(), policy=default); b = msg.get_body(("html",)).get_content()
cids = {p["Content-ID"].strip("<>") for p in msg.walk() if p["Content-ID"]}; used = set(re.findall(r'src="cid:([^"]+)"', b))
secs = re.findall(r'text-transform:uppercase;">(\d\d)</td>.*?padding-top:6px;">(.*?)</div>', b, re.S)
bad = [w for w in ("Tuncay", "Shimano distribution", "[Video", "UNSUB", "None", "nan") if w in re.sub(r"<[^>]+>", " ", b)]
ok = used == cids and "Product picks" in secs[0][1] and b.count("Sell it to:") == 4 and b.count(">Tip:<") >= 2 and not bad
print("subject:", subj); print("sections:", [s[1] for s in secs]); print("CHECK", "OK" if ok else f"FAILED cids={used == cids} picks={b.count('Sell it to:')} pro={b.count('>Tip:<')} bad={bad}")
sys.exit(0 if ok else 1)
