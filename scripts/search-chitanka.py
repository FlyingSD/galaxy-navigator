"""Search chitanka FTS5 database for space-related Bulgarian literary text."""
import sqlite3
import sys
import io

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

DB_PATH = r'~\Desktop\Bulgarian-lpq\data\chitanka_chunks.db'

db = sqlite3.connect(DB_PATH)

# FTS5 search for space-related terms
query = 'звезда OR планета OR космос OR съзвездие OR галактика OR орбита'
print(f"FTS5 query: {query}")
print("=" * 60)

rows = db.execute(
    "SELECT file_id, chunk_idx, content FROM chunks WHERE chunks MATCH ? LIMIT 20",
    (query,)
).fetchall()

print(f"Found: {len(rows)} chunks\n")

for i, (file_id, chunk_idx, content) in enumerate(rows):
    snippet = content[:500] if content else ""
    print(f"[{i+1}] file={file_id} chunk={chunk_idx}")
    print(snippet)
    print("-" * 60)

db.close()
