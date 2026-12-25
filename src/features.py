
import json
import re
import zlib
from collections import Counter


TOKEN_RE = re.compile(r"[a-z0-9]+")


def tokenize(text: str) -> list[str]:
    return TOKEN_RE.findall(str(text).lower())


def stable_hash(s: str) -> int:
    return zlib.crc32(s.encode("utf-8"))


class Featurizer:

    UNK = 0

    def __init__(
        self,
        vocab: dict[str, int],
        ngrams: int = 2,
        buckets: int = 200_000
    ):
        self.vocab = vocab
        self.ngrams = ngrams
        self.buckets = buckets

    @classmethod
    def fit(
        cls,
        texts,
        ngrams=2,
        min_count=2,
        buckets=200_000
    ):
        counts = Counter(
            token
            for text in texts
            for token in tokenize(text)
        )

        words = sorted(
            word for word, count in counts.items()
            if count >= min_count
        )

        vocab = {
            word: index + 1
            for index, word in enumerate(words)
        }

        return cls(vocab, ngrams, buckets)

    @property
    def num_embeddings(self) -> int:
        extra = self.buckets if self.ngrams >= 2 else 0
        return len(self.vocab) + 1 + extra

    def transform_one(self, text: str) -> list[int]:

        tokens = tokenize(text)

        ids = [
            self.vocab.get(token, self.UNK)
            for token in tokens
        ]

        if self.ngrams >= 2:

            offset = len(self.vocab) + 1

            bigram_ids = [
                offset + stable_hash(a + " " + b) % self.buckets
                for a, b in zip(tokens, tokens[1:])
            ]

            ids += bigram_ids

        return ids or [self.UNK]

    def save(self, path):

        with open(path, "w") as file:
            json.dump(
                {
                    "vocab": self.vocab,
                    "ngrams": self.ngrams,
                    "buckets": self.buckets
                },
                file
            )

    @classmethod
    def load(cls, path):

        with open(path) as file:
            data = json.load(file)

        return cls(
            data["vocab"],
            data["ngrams"],
            data["buckets"]
        )
