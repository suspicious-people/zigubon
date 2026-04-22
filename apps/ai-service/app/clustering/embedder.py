def embed_documents(documents: list[str]) -> list[list[float]]:
    vectors: list[list[float]] = []
    for text in documents:
        length = float(len(text))
        vectors.append([length, length % 7, length % 13])
    return vectors
