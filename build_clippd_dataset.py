import re
import time
import requests
import pandas as pd
from bs4 import BeautifulSoup
from pathlib import Path

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36"
}
BASE_URL = "https://scoreboard.clippd.com"
DATA_DIR = Path(__file__).parent / "data_csv"
DATA_DIR.mkdir(exist_ok=True)


def parse_to_par(val):
    """Converts 'E', '+2', '-5' into integer to_par values (0, 2, -5)."""
    if pd.isna(val):
        return None
    s = str(val).strip().upper()
    if s == "E":
        return 0
    if re.match(r"^[+-]?\d+$", s):
        return int(s)
    return None


def parse_rank(val):
    """Extracts an integer rank from strings like '#12', '12', or ''."""
    if not val:
        return None
    s = str(val).replace("|", "").replace("#", "").strip()
    return int(s) if s.isdigit() else None


def parse_player_cell(raw_cell):
    """Splits a pipe-separated player cell into (player_name, school_name, is_individual, inline_rank)."""
    parts = [p.strip() for p in str(raw_cell).split("|") if p.strip()]
    is_ind = False
    rank = None
    clean_parts = []

    for p in parts:
        if "(IND)" in p.upper():
            is_ind = True
            p = re.sub(r"\(IND\)", "", p, flags=re.IGNORECASE).strip()
        if re.match(r"^#\d+$", p):
            rank = int(p.replace("#", ""))
            continue
        if p:
            clean_parts.append(p)

    player_name = clean_parts[0] if len(clean_parts) >= 1 else ""
    school_name = clean_parts[1] if len(clean_parts) >= 2 else ""
    return player_name, school_name, is_ind, rank


def parse_team_cell(raw_cell):
    """Splits a pipe-separated team cell into (school_name, inline_rank)."""
    parts = [p.strip() for p in str(raw_cell).split("|") if p.strip()]
    rank = None
    clean_parts = []
    for p in parts:
        if re.match(r"^#\d+$", p):
            rank = int(p.replace("#", ""))
            continue
        if p:
            clean_parts.append(p)
    school_name = clean_parts[0] if clean_parts else ""
    return school_name, rank


def extract_tournament_metadata(soup, tournament_id):
    """Extracts tournament name, gender, and date string from the page title and text."""
    raw_title = soup.title.string.strip() if soup.title and soup.title.string else ""

    if "(Women)" in raw_title:
        gender = "Women"
    elif "(Men)" in raw_title:
        gender = "Men"
    else:
        gender = "Unknown"

    tourney_name = re.sub(r"^SCOREBOARD\s*-\s*", "", raw_title, flags=re.IGNORECASE)
    tourney_name = re.sub(
        r"\s*(?:\(Men\)|\(Women\))?\s*(?:Player|Team)?\s*Leaderboard$",
        "",
        tourney_name,
        flags=re.IGNORECASE,
    ).strip()
    if not tourney_name:
        tourney_name = f"Tournament_{tournament_id}"

    page_text = soup.get_text(" ", strip=True)
    date_match = re.search(
        r"((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}(?:\s*[-–]\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+)?\d{1,2})?,?\s+202\d)",
        page_text,
    )
    date_info = date_match.group(1).strip() if date_match else ""

    return tourney_name, gender, date_info


def scrape_player_leaderboard(tournament_id):
    """Scrapes player-level round scores from /scoring/player. Skips Women's events."""
    url = f"{BASE_URL}/tournaments/{tournament_id}/scoring/player"
    resp = requests.get(url, headers=HEADERS, timeout=15)
    if resp.status_code != 200:
        return [], set(), "Unknown"

    soup = BeautifulSoup(resp.text, "html.parser")
    tourney_name, gender, date_info = extract_tournament_metadata(soup, tournament_id)

    if gender == "Women":
        return [], set(), "Women"

    discovered_teams = {
        m.group(1)
        for a in soup.find_all("a", href=re.compile(r"/teams/\d+"))
        if (m := re.search(r"/teams/(\d+)", a["href"]))
    }

    table = soup.find("table")
    if not table:
        return [], discovered_teams, gender

    thead = table.find("thead")
    header_tr = thead.find("tr") if thead else table.find("tr")
    if not header_tr:
        return [], discovered_teams, gender
    headers = [th.get_text(" ", strip=True) for th in header_tr.find_all("th")]
    round_cols = [h for h in headers if re.match(r"^RD\d+$", h.upper())]

    tbody = table.find("tbody")
    if not tbody:
        return [], discovered_teams, gender

    round_records = []
    for tr in tbody.find_all("tr", recursive=False):
        td_tags = tr.find_all(["td", "th"], recursive=False)
        cells = [td.get_text("|", strip=True) for td in td_tags]
        if len(cells) != len(headers):
            continue
        row = dict(zip(headers, cells))

        player_col = row.get("player") or row.get("Player") or ""
        player_name, school_name, is_ind, inline_rank = parse_player_cell(player_col)
        col_rank = parse_rank(row.get("Rank") or row.get("rank"))
        clippd_rank = col_rank if col_rank is not None else inline_rank

        finish = row.get("#", "").replace("|", "").strip()
        thru = row.get("Thru", "").replace("|", "").strip()

        for r_col in round_cols:
            r_num = int(re.sub(r"\D", "", r_col))
            raw_score = row.get(r_col, "").replace("|", "").strip().upper()
            to_par = parse_to_par(raw_score)

            if to_par is not None:
                status = "COMPLETED"
            elif raw_score in ("WD", "DQ", "DNF", "CNCL"):
                status = raw_score
            else:
                continue

            round_records.append({
                "tournament_id": f"CLIPPD_{tournament_id}",
                "tournament_name": tourney_name,
                "date_info": date_info,
                "player_name": player_name,
                "school_name": school_name,
                "clippd_rank": clippd_rank,
                "is_individual": is_ind,
                "round_num": r_num,
                "to_par": to_par,
                "status": status,
                "tourney_finish": finish,
                "thru": thru,
                "pts": row.get("Pts", "").replace("|", "").strip(),
            })

    return round_records, discovered_teams, gender


def scrape_team_leaderboard(tournament_id):
    """Scrapes team-level results from /scoring/team, ignoring nested hole-by-hole tables."""
    url = f"{BASE_URL}/tournaments/{tournament_id}/scoring/team"
    resp = requests.get(url, headers=HEADERS, timeout=15)
    if resp.status_code != 200:
        return [], set()

    soup = BeautifulSoup(resp.text, "html.parser")
    discovered_teams = {
        m.group(1)
        for a in soup.find_all("a", href=re.compile(r"/teams/\d+"))
        if (m := re.search(r"/teams/(\d+)", a["href"]))
    }

    table = soup.find("table")
    if not table:
        return [], discovered_teams

    thead = table.find("thead")
    if not thead or not thead.find("tr"):
        return [], discovered_teams
    headers = [th.get_text(" ", strip=True) for th in thead.find("tr").find_all("th")]
    round_cols = [h for h in headers if re.match(r"^RD\d+$", h.upper())]

    tbody = table.find("tbody")
    if not tbody:
        return [], discovered_teams

    team_records = []
    for tr in tbody.find_all("tr", recursive=False):
        td_tags = tr.find_all(["td", "th"], recursive=False)
        cells = [td.get_text("|", strip=True) for td in td_tags]
        if len(cells) != len(headers):
            continue
        row = dict(zip(headers, cells))

        team_col = row.get("team") or row.get("Team") or ""
        school_name, inline_rank = parse_team_cell(team_col)
        if not school_name:
            continue

        col_rank = parse_rank(row.get("Rank") or row.get("rank"))
        team_rank = col_rank if col_rank is not None else inline_rank

        finish = row.get("#", "").replace("|", "").strip()
        total_to_par = parse_to_par(row.get("Total", "").replace("|", "").strip())
        thru = row.get("Thru", "").replace("|", "").strip()
        pts = row.get("Pts", "").replace("|", "").strip()

        for r_col in round_cols:
            r_num = int(re.sub(r"\D", "", r_col))
            raw_score = row.get(r_col, "").replace("|", "").strip().upper()
            round_to_par = parse_to_par(raw_score)
            if round_to_par is None and raw_score not in ("WD", "DQ", "DNF", "CNCL"):
                continue

            team_records.append({
                "tournament_id": f"CLIPPD_{tournament_id}",
                "school_name": school_name,
                "team_rank": team_rank,
                "team_finish": finish,
                "total_to_par": total_to_par,
                "round_num": r_num,
                "round_to_par": round_to_par,
                "thru": thru,
                "pts": pts,
            })

    return team_records, discovered_teams


def get_all_d1_teams(max_pages=15):
    """Pulls all NCAA Division I Men's team IDs from Scoreboard's rankings pages."""
    team_ids = []
    seen = set()

    for page in range(1, max_pages + 1):
        url = (
            f"{BASE_URL}/rankings/leaderboard"
            f"?rankingType=Team&gender=Men&division=NCAA+Division+I&page={page}"
        )
        resp = requests.get(url, headers=HEADERS, timeout=15)
        if resp.status_code != 200:
            break

        soup = BeautifulSoup(resp.text, "html.parser")
        new_on_page = 0

        for a in soup.find_all("a", href=re.compile(r"/teams/\d+")):
            m = re.search(r"/teams/(\d+)", a["href"])
            if m and m.group(1) not in seen:
                seen.add(m.group(1))
                team_ids.append(m.group(1))
                new_on_page += 1

        if new_on_page == 0:
            break
        time.sleep(1)

    print(f"Seeded {len(team_ids)} NCAA D-I Men's teams from rankings.")
    return team_ids


def get_team_tournaments(team_id, seasons=(2027, 2026)):
    """Finds all tournament IDs on a school's schedule page across seasons."""
    tids = set()
    for season in seasons:
        url = f"{BASE_URL}/teams/{team_id}?season={season}"
        resp = safe_get(url)
        if resp.status_code == 200:
            soup = BeautifulSoup(resp.text, "html.parser")
            for a in soup.find_all("a", href=re.compile(r"/tournaments/\d+")):
                m = re.search(r"/tournaments/(\d+)", a["href"])
                if m:
                    tids.add(m.group(1))
        time.sleep(1.5)
    return tids

def safe_get(url, retries=3, backoff=10):
    for attempt in range(retries):
        try:
            return requests.get(url, headers=HEADERS, timeout=15)
        except requests.RequestException as e:
            if attempt == retries - 1:
                print(f"   -> Network error on {url}: {e}")
                return None
            print(f"   -> Connection blip, retrying in {backoff}s...")
            time.sleep(backoff)


if __name__ == "__main__":
    rounds_file = DATA_DIR / "clippd_scraped_rounds.csv"
    teams_file = DATA_DIR / "clippd_scraped_team_results.csv"
    skipped_file = DATA_DIR / "skipped_tournaments.txt"

    MAX_TOURNAMENTS_THIS_RUN = 1000  # High enough to drain the full D-I Men's queue
    SEASONS = (2027, 2026)

    already_scraped = set()
    if rounds_file.exists():
        existing_df = pd.read_csv(rounds_file, usecols=["tournament_id"])
        already_scraped = set(
            existing_df["tournament_id"].str.replace("CLIPPD_", "", regex=False).unique()
        )

    if skipped_file.exists():
        already_scraped |= set(skipped_file.read_text().splitlines())

    if already_scraped:
        print(f"Resuming: {len(already_scraped)} tournaments already processed.")

    team_queue = ["2672", "3961", "2128", "2353", "2430", "3277"]
    visited_teams = set()
    tourney_queue = []
    seen_tourneys = set(already_scraped)

    scraped_this_run = 0

    while (team_queue or tourney_queue) and scraped_this_run < MAX_TOURNAMENTS_THIS_RUN:
        if not tourney_queue and team_queue:
            current_team = team_queue.pop(0)
            if current_team in visited_teams:
                continue
            visited_teams.add(current_team)
            print(f"\nScanning schedule for team {current_team} (Teams visited: {len(visited_teams)})...")

            new_tids = get_team_tournaments(current_team, seasons=SEASONS)
            for tid in sorted(new_tids):
                if tid not in seen_tourneys:
                    seen_tourneys.add(tid)
                    tourney_queue.append(tid)
            continue

        tid = tourney_queue.pop(0)
        scraped_this_run += 1
        print(f"[{scraped_this_run}/{MAX_TOURNAMENTS_THIS_RUN}] Scraping tournament {tid}...")

        player_records, p_teams, gender = scrape_player_leaderboard(tid)

        if gender == "Women":
            with open(skipped_file, "a") as f:
                f.write(f"{tid}\n")
            print(f"   -> Skipped (Women's event) | Queue: {len(tourney_queue)} tourneys")
            time.sleep(1)
            continue

        team_records, t_teams = scrape_team_leaderboard(tid)

        for new_team in (p_teams | t_teams):
            if new_team not in visited_teams and new_team not in team_queue:
                team_queue.append(new_team)

        if player_records:
            df_p = pd.DataFrame(player_records)
            df_p.to_csv(rounds_file, mode="a", index=False, header=not rounds_file.exists())
        else:
            with open(skipped_file, "a") as f:
                f.write(f"{tid}\n")

        if team_records:
            df_t = pd.DataFrame(team_records)
            df_t.to_csv(teams_file, mode="a", index=False, header=not teams_file.exists())

        print(
            f"   -> Saved {len(player_records)} player-rounds & {len(team_records)} team-rounds | "
            f"Queue: {len(tourney_queue)} tourneys, {len(team_queue)} teams"
        )
        time.sleep(2)

    print(f"\nBatch complete! Processed {scraped_this_run} tournaments.")
    from sync_db import build_clean_tables
    build_clean_tables()