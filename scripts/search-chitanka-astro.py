"""Search chitanka for astronomical/scientific text about space."""
import sqlite3
import sys
import io

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

DB_PATH = r'~\Desktop\Bulgarian-lpq\data\chitanka_chunks.db'
db = sqlite3.connect(DB_PATH)

# More specific queries to find scientific/astronomical text
queries = [
    '"слънчева система"',
    '"червено джудже"',
    '"светлинни години"',
    '"обитаема зона"',
    '"главна последователност"',
    '"бяло джудже"',
    '"неутронна звезда"',
    '"черна дупка"',
    '"млечен път"',
    'екзопланета',
    '"спектрален клас"',
    'свръхнова',
]

for q in queries:
    rows = db.execute(
        "SELECT file_id, chunk_idx, content FROM chunks WHERE chunks MATCH ? LIMIT 3",
        (q,)
    ).fetchall()

    if rows:
        print(f"=== {q} — {len(rows)} резултата ===")
        for file_id, chunk_idx, content in rows:
            # Show first 300 chars
            print(f"  [{file_id}:{chunk_idx}] {content[:300]}")
            print()
    else:
        print(f"=== {q} — НИЩО ===")
    print()

db.close()
