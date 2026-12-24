# Dealer News - monthly newsletter

Run: `python3 -I run_month.py --repo <clone of Shmnordbooks/orderbook> --out <folder> [--month YYYY-MM]`
Result: `dealer-news-NN-month-year.eml` (Outlook draft, photos inside, no recipients) and `...-preview.html`. The last line must say `CHECK OK`.

- `plan.json` - content of every month: shoe, pedal, helmet, PRO pick, PRO theme (4 products), dealer tip, video, cover. After 2027 the same month is used again.
- Read live from the order book: stock, best sellers (top-picks.js), events (events-data.js), Shimano news (news-data.js, shimano.com links of the last 60 days only).
- A pick that is out of stock is replaced by the next month's pick (a NOTE is printed). PRO theme products that are out of stock are left out.
- `config.json` - `portal` is the address used in all links. Change it when the portal moves to its new domain.
- `offer.json` (optional) - `{"title": "...", "text": "...", "until": "YYYY-MM-DD"}` shows a campaign box until that date.
- `img/` - photos. A new product in `plan.json` needs a 600x400 photo here (`local`), a new video needs `yt-<id>.jpg`.

Fixed rules: English only; Product picks always first; no prices, no names, no sign-off; one video from the official #RideShimano channel.
