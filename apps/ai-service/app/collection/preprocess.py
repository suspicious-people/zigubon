def preprocess_articles(articles: list[dict[str, str]]) -> list[dict[str, str]]:
    processed: list[dict[str, str]] = []
    for article in articles:
        processed.append(
            {
                **article,
                "body": article.get("body", "").strip(),
            }
        )
    return processed
