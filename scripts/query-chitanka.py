import sqlite3
import sys

db = sqlite3.connect(r'~\Desktop\Bulgarian-lpq\data\chitanka_chunks.db')
cur = db.cursor()

# Schema
schema = cur.execute("SELECT sql FROM sqlite_master WHERE name='chunks'").fetchone()
print("SCHEMA:", schema[0][:400])
count = cur.execute("SELECT COUNT(*) FROM chunks").fetchone()
print("ROWS:", count[0])

# Columns
cols = [d[1] for d in cur.execute("PRAGMA table_info(chunks)").fetchall()]
print("COLUMNS:", cols)
print()

# Search for space/cosmos related text using FTS5
search_terms = ["космос", "звезда", "планета", "съзвездие", "галактика", "слънце", "орбита"]

for term in search_terms:
    try:
        results = cur.execute(
            "SELECT rowid, text FROM chunks WHERE chunks MATCH ? LIMIT 3",
            (term,)
        ).fetchall()
        print(f"=== '{term}' — {len(results)} results ===")
        for rowid, text in results:
            snippet = text[:250] if text else ""
            print(f"  [{rowid}] {snippet}...")
            print()
    except Exception as e:
        print(f"  ERROR for '{term}': {e}")
        # Try without FTS
        try:
            results = cur.execute(
                "SELECT rowid, text FROM chunks WHERE text LIKE ? LIMIT 3",
                (f"%{term}%",)
            ).fetchall()
            print(f"  (LIKE fallback) {len(results)} results")
            for rowid, text in results:
                snippet = text[:250] if text else ""
                print(f"  [{rowid}] {snippet}...")
                print()
        except Exception as e2:
            print(f"  LIKE also failed: {e2}")

db.close()
