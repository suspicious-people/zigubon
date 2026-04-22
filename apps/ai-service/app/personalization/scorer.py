def score_user_interests(
    interests: list[str], issue_ids: list[str]
) -> dict[str, float]:
    score = float(len(interests)) / max(1, len(issue_ids))
    return {issue_id: score for issue_id in issue_ids}
