import json
import re
import sys

import numpy as np
import wordfreq
from tokenizers import Tokenizer

LANGUAGES = ["en", "tr", "pl", "de", "es", "fr", "pt", "it", "nl"]
WORDS_PER_LANGUAGE = 30000


def read_vectors(path):
    with open(path, "rb") as file:
        size = int.from_bytes(file.read(8), "little")
        table = json.loads(file.read(size))["embeddings"]
    start, _ = table["data_offsets"]
    kind = {"F32": "<f4", "F16": "<f2"}[table["dtype"]]
    return np.memmap(path, dtype=kind, mode="r", offset=8 + size + start, shape=tuple(table["shape"]))


def is_latin(piece):
    return re.fullmatch(r"[▁\u0000-\u024f]*", piece) is not None


def pick_pieces(tokenizer, vocabulary):
    keep = {word for word in vocabulary if len(word.strip("▁")) <= 1}
    for language in LANGUAGES:
        for word in wordfreq.top_n_list(language, WORDS_PER_LANGUAGE, wordlist="best"):
            if re.fullmatch(r"[^\W\d_]+", word):
                keep.update(tokenizer.encode(word, add_special_tokens=False).tokens)
    keep.discard("[UNK]")
    return [i for i, word in enumerate(vocabulary) if word in keep and is_latin(word)]


def main(model, tokenizer_file, out):
    with open(tokenizer_file, encoding="utf-8") as file:
        vocabulary = json.load(file)["model"]["vocab"]
    words = [word for word, _ in vocabulary]
    rows = pick_pieces(Tokenizer.from_file(tokenizer_file), words)
    vectors = read_vectors(model)[rows].astype("f2").astype("f4")

    # 4 bits for every number, so 512 MB becomes 15 MB
    scale = (np.abs(vectors).max(1) + 1e-9).astype("<f4")
    small = (np.round(vectors / scale[:, None] * 7) + 7).astype(np.uint8)
    with open(f"{out}/vectors.bin", "wb") as file:
        file.write(scale.tobytes() + (small[:, 0::2] | small[:, 1::2] << 4).tobytes())
    with open(f"{out}/words.json", "w", encoding="utf-8") as file:
        json.dump({"words": [words[i] for i in rows], "scores": [round(vocabulary[i][1], 2) for i in rows]}, file, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main(*sys.argv[1:4])
