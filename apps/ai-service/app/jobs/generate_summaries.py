from app.summarization.summarizer import summarize_issue


def run(issue_ids: list[str]) -> dict[str, str]:
    return {issue_id: summarize_issue(issue_id, "ko") for issue_id in issue_ids}


if __name__ == "__main__":
    print(run(["issue-1"]))
