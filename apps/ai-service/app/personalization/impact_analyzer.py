def analyze_personalized_impact(scores: dict[str, float]) -> list[dict[str, float]]:
    return [
        {"issue_id": issue_id, "score": score}
        for issue_id, score in sorted(
            scores.items(), key=lambda pair: pair[1], reverse=True
        )
    ]
