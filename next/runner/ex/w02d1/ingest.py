# Build-time ingestion, step 1: split the handbook into chunks.
# Later today these chunks get embedded with Titan and indexed in pgvector.
import tomllib
from langchain_text_splitters import RecursiveCharacterTextSplitter

with open("chunking.toml", "rb") as f:
    cfg = tomllib.load(f)["splitter"]

splitter = RecursiveCharacterTextSplitter(
    chunk_size=cfg["chunk_size"],
    chunk_overlap=0,  # TODO 2: read this from the config file, like chunk_size
    separators=cfg["separators"],
)


def split_handbook(path="handbook.txt"):
    with open(path) as f:
        return splitter.split_text(f.read())


if __name__ == "__main__":
    for i, chunk in enumerate(split_handbook()):
        print(f"Chunk {i + 1}, {len(chunk)} characters")
        print(chunk)
        print()
