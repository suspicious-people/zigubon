from app.collection.collector import collect_articles
from app.collection.preprocess import preprocess_articles


def run() -> list[dict[str, str]]:
    articles = collect_articles()
    return preprocess_articles(articles)


if __name__ == "__main__":
    print(run())
