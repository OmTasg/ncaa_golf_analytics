# import requests
# import pandas as pd
# from io import StringIO
# from pathlib import Path

# # 2026 NCAA D-I Men's Championship Stroke Play Leaderboard
# TOURNAMENT_ID = "243252"
# url = f"https://scoreboard.clippd.com/tournaments/{TOURNAMENT_ID}/scoring/player"

# headers = {
#     "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36"
# }

# print(f"Fetching {url}...")
# response = requests.get(url, headers=headers)
# print(f"HTTP Status: {response.status_code}")

# if response.status_code == 200:
#     # Read all HTML tables on the page into Pandas DataFrames
#     tables = pd.read_html(StringIO(response.text))
#     print(f"Found {len(tables)} table(s)!")
    
#     df = tables[0]
#     print("\nColumns found:", list(df.columns))
#     print("\nFirst 5 rows:")
#     print(df.head(5))
    
#     # Save into your data_csv folder so you can inspect it
#     out_path = Path(__file__).parent / "data_csv" / f"test_tourney_{TOURNAMENT_ID}.csv"
#     df.to_csv(out_path, index=False)
#     print(f"\nSaved to {out_path}")
# else:
#     print("Blocked or failed to load page.")



import requests
from bs4 import BeautifulSoup

headers = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"}

# 1. Inspect Player Page (Title, Headings, and First Row Links)
p_soup = BeautifulSoup(requests.get("https://scoreboard.clippd.com/tournaments/246239/scoring/player", headers=headers).text, "html.parser")
print("Page <title>:", p_soup.title.string if p_soup.title else None)
print("All h1/h2:", [h.get_text(" ", strip=True) for h in p_soup.find_all(["h1", "h2"])])
first_row = p_soup.find("tbody").find("tr")
print("Links in first player row:", [a["href"] for a in first_row.find_all("a", href=True)])

# 2. Inspect Team Page (Headers & First Row)
t_soup = BeautifulSoup(requests.get("https://scoreboard.clippd.com/tournaments/246239/scoring/team", headers=headers).text, "html.parser")
t_table = t_soup.find("table")
if t_table:
    print("\nTeam table headers:", [th.get_text(" ", strip=True) for th in t_table.find_all("th")])
    t_row = t_table.find("tbody").find("tr")
    print("First team row:", [td.get_text("|", strip=True) for td in t_row.find_all(["td", "th"])])
    print("Links in first team row:", [a["href"] for a in t_row.find_all("a", href=True)])
else:
    print("\nNo table found on /scoring/team")