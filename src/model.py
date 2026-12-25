
import torch
from torch import nn


class FastText(nn.Module):

    def __init__(
        self,
        num_embeddings: int,
        dim: int,
        num_classes: int
    ):
        super().__init__()

        # Look up embeddings and calculate their mean
        self.embedding = nn.EmbeddingBag(
            num_embeddings,
            dim,
            mode="mean"
        )

        # Map the averaged vector to output classes
        self.fc = nn.Linear(dim, num_classes)

        # Initialize weights
        r = 1.0 / dim

        self.embedding.weight.data.uniform_(-r, r)
        self.fc.weight.data.zero_()
        self.fc.bias.data.zero_()

    def forward(
        self,
        ids: torch.Tensor,
        offsets: torch.Tensor
    ) -> torch.Tensor:

        embedded = self.embedding(ids, offsets)

        logits = self.fc(embedded)

        return logits


def collate(batch_ids: list[list[int]]):

    offsets = [0]

    for ids in batch_ids[:-1]:
        offsets.append(offsets[-1] + len(ids))

    flat = [
        token_id
        for ids in batch_ids
        for token_id in ids
    ]

    return (
        torch.tensor(flat, dtype=torch.long),
        torch.tensor(offsets, dtype=torch.long)
    )
